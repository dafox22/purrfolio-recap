// Sealing the goal for next year onchain (build notes, "Seal it onchain").
// The user's wallet signs one transaction that only writes a note (a Memo), and our fee payer
// pays its fee. Three steps:
//   prepare  the server builds the transaction, signs it as fee payer and hands it to the app
//   (wallet) the wallet adds its signature and sends it
//   confirm  the server asks Solana whether exactly that transaction landed, and only then
//            stores the promise
//
// What keeps the fee payer safe:
// - It signs only a transaction this file built: one Memo instruction with our text and the
//   signed in wallet as the only other signer. No request can hand it bytes to sign.
// - The goal text passes the same rules as in the app before it is written anywhere.
// - Only a wallet with a finished recap of its own can seal: the goal screen comes after the
//   story, so a wallet that never saw a story has no goal to seal.
// - One sealed goal per wallet, for good, and ten tries to get there (Foxy, 10 Dec). A try is
//   a transaction handed to the wallet: each can cost the fee payer 10,000 lamports at most, so
//   a wallet can never cost more than ten fees. Tries are counted before the Solana node is
//   asked anything, so they also cap our calls to it.
// - No cap for all wallets together (Foxy, 10 Dec): sealing runs as long as the fee payer has
//   SOL. When it runs out the user is told so, and nothing is signed.
// - The server never trusts the app about the outcome. The transaction's name on chain is the
//   fee payer's own signature, known before the wallet opens: the server looks that name up
//   itself. A landed transaction with that name can only be the one built here.
// - Log lines carry counts only: no address, no goal text, no signature, never the key.

import { createHmac, timingSafeEqual } from 'node:crypto'
import { RECAP_YEAR } from './recap-jobs.ts'
import { SEAL_FEE_LAMPORTS, type FeePayer, type SolanaRpc } from './solana.ts'

// The same limits as the goal field of the app (mobile/features/recap/own-goal.ts).
const GOAL_MAX_WORDS = 6
const GOAL_MAX_CHARS = 48
const GOAL_MAX_WORD_CHARS = 16
// Latin letters with accents, single spaces, and $ ' ! ? , -  No digits, no dots, no slashes:
// no amounts, no links, no names and no addresses get written onchain through us.
const GOAL_ALLOWED = /^[A-Za-zÀ-ÖØ-öø-ɏ$'!?,-]+( [A-Za-zÀ-ÖØ-öø-ɏ$'!?,-]+)*$/

// How many transactions a wallet can be handed, for good. One of them can become its seal.
// A closed wallet or a failed send uses a try; a server that could not build one does not.
export const SEAL_TRIES_PER_WALLET = 10
// A ticket is good for this long. A blockhash lives about a minute and a half.
const TICKET_TTL_MS = 15 * 60 * 1000
// With less than this the fee payer cannot pay: sealing is off. An account on Solana has to
// keep 890,880 lamports (the rent exempt minimum) after it paid a fee, or the fee is refused.
const MIN_BALANCE_LAMPORTS = 890_880 + SEAL_FEE_LAMPORTS * 2
// Under this (500 seals) the log warns that the fee payer needs SOL soon.
const LOW_BALANCE_LAMPORTS = SEAL_FEE_LAMPORTS * 500

export interface SealedPromise {
  wallet: string
  // The year of the recap the goal was set in. The goal itself is for the year after.
  year: number
  goal: string
  signature: string
  createdAt: number
}

export interface PromiseStore {
  // Stores the promise, unless this wallet has one for the year already: the first one stays.
  // Returns the one that is stored.
  save(promise: SealedPromise): Promise<SealedPromise>
  get(wallet: string, year: number): Promise<SealedPromise | null>
  // Counts one more try for this wallet, if it has one left. Atomic when hosted.
  reserve(wallet: string, tries: number): Promise<boolean>
  // Gives a try back: no transaction was built for it.
  release(wallet: string): Promise<void>
}

export class MemoryPromiseStore implements PromiseStore {
  private promises = new Map<string, SealedPromise>()
  private counts = new Map<string, number>()

  async save(promise: SealedPromise) {
    const key = `${promise.wallet}|${promise.year}`
    if (!this.promises.has(key)) this.promises.set(key, { ...promise })
    return { ...this.promises.get(key)! }
  }

  async get(wallet: string, year: number) {
    const promise = this.promises.get(`${wallet}|${year}`)
    return promise ? { ...promise } : null
  }

  async reserve(wallet: string, tries: number) {
    const used = this.counts.get(wallet) ?? 0
    if (used >= tries) return false
    this.counts.set(wallet, used + 1)
    return true
  }

  async release(wallet: string) {
    this.counts.set(wallet, Math.max(0, (this.counts.get(wallet) ?? 0) - 1))
  }
}

// The goal as it may be written onchain, or null when it breaks a rule. Nothing is repaired
// here: the app sends the goal clean, and anything else is refused.
export function sealGoal(input: unknown): string | null {
  if (typeof input !== 'string' || input.length === 0 || input.length > GOAL_MAX_CHARS) return null
  if (!GOAL_ALLOWED.test(input)) return null
  const words = input.split(' ')
  if (words.length > GOAL_MAX_WORDS || words.some((word) => word.length > GOAL_MAX_WORD_CHARS)) return null
  return input
}

export const sealMemo = (goal: string) => `Purrfolio Recap ${RECAP_YEAR} | goal: ${goal}`

interface Ticket {
  wallet: string
  goal: string
  signature: string
  lastValidBlockHeight: number
  createdAt: number
}

export type PrepareResult = { ok: true; transaction: string; ticket: string } | { ok: false; reason: 'bad_goal' | 'no_recap' | 'sealed' | 'limit' | 'empty' | 'off' }
export type ConfirmResult = { status: 'sealed'; signature: string } | { status: 'pending' | 'expired' | 'failed' | 'bad_ticket' }

export interface SealsOptions {
  feePayer: FeePayer
  rpc: SolanaRpc
  promises: PromiseStore
  // True when this wallet owns the finished recap with this id.
  hasRecap: (wallet: string, recap: string) => Promise<boolean>
  // Signs the tickets. The session secret of the server.
  secret: string
  now?: () => number
  log?: (line: string) => void
  tries?: number
}

export class Seals {
  private feePayer: FeePayer
  private rpc: SolanaRpc
  private promises: PromiseStore
  private hasRecap: (wallet: string, recap: string) => Promise<boolean>
  private secret: Buffer
  private now: () => number
  private log: (line: string) => void
  private tries: number

  constructor(options: SealsOptions) {
    this.feePayer = options.feePayer
    this.rpc = options.rpc
    this.promises = options.promises
    this.hasRecap = options.hasRecap
    // Not the bare session secret: a ticket can never pass for a session token or the other way.
    this.secret = createHmac('sha256', options.secret).update('seal ticket v1').digest()
    this.now = options.now ?? Date.now
    this.log = options.log ?? ((line) => console.log(line))
    this.tries = options.tries ?? SEAL_TRIES_PER_WALLET
  }

  // The promise of a wallet for this recap year, as stored after its seal was confirmed.
  async read(wallet: string): Promise<SealedPromise | null> {
    return this.promises.get(wallet, RECAP_YEAR)
  }

  // `wallet` is the signed in wallet: it proved itself with a signature at sign in, and it is
  // the only wallet whose goal this request can seal. `recapInput`: the id of its finished recap.
  async prepare(wallet: string, goalInput: unknown, recapInput: unknown): Promise<PrepareResult> {
    const goal = sealGoal(goalInput)
    if (!goal) return { ok: false, reason: 'bad_goal' }
    if (wallet === this.feePayer.address) return { ok: false, reason: 'bad_goal' }
    if (typeof recapInput !== 'string' || recapInput.length === 0 || recapInput.length > 100) return { ok: false, reason: 'no_recap' }
    if (!(await this.hasRecap(wallet, recapInput))) return { ok: false, reason: 'no_recap' }
    // A wallet seals once. Its promise is on Solana for good, a second one is not paid for.
    if (await this.promises.get(wallet, RECAP_YEAR)) return { ok: false, reason: 'sealed' }
    // Counted before anything is asked of the Solana node or signed.
    if (!(await this.promises.reserve(wallet, this.tries))) {
      this.log('seal refused: the wallet has no tries left')
      return { ok: false, reason: 'limit' }
    }
    let latest: { blockhash: string; lastValidBlockHeight: number }
    try {
      const [balance, hash] = await Promise.all([this.rpc.balance(this.feePayer.address), this.rpc.latestBlockhash()])
      // An empty fee payer cannot pay: say so before the wallet opens for nothing.
      if (balance < MIN_BALANCE_LAMPORTS) {
        await this.promises.release(wallet).catch(() => {})
        this.log('seal warning: the fee payer is out of SOL, sealing is paused')
        return { ok: false, reason: 'empty' }
      }
      if (balance < LOW_BALANCE_LAMPORTS) this.log(`seal warning: the fee payer is running low, about ${Math.floor((balance - MIN_BALANCE_LAMPORTS) / SEAL_FEE_LAMPORTS)} seals left`)
      latest = hash
    } catch (error) {
      // Nothing was built, so the try is not used up.
      await this.promises.release(wallet).catch(() => {})
      this.log(`seal prepare failed: ${error instanceof Error ? error.message : 'unknown error'}`)
      return { ok: false, reason: 'off' }
    }
    const built = this.feePayer.memoTransaction({ signer: wallet, blockhash: latest.blockhash, memo: sealMemo(goal) })
    const ticket: Ticket = { wallet, goal, signature: built.signature, lastValidBlockHeight: latest.lastValidBlockHeight, createdAt: this.now() }
    this.log('seal prepared')
    return { ok: true, transaction: Buffer.from(built.transaction).toString('base64'), ticket: this.signTicket(ticket) }
  }

  // Has the transaction of this ticket landed? Only then the promise is stored.
  // pending: not seen yet, it can still land. expired: its blockhash is too old, it can never
  // land. failed: it landed with an error (nothing was written).
  async confirm(wallet: string, ticketInput: unknown): Promise<ConfirmResult> {
    const ticket = this.readTicket(ticketInput)
    if (!ticket || ticket.wallet !== wallet) return { status: 'bad_ticket' }
    const state = await this.rpc.signatureState(ticket.signature)
    if (state === 'failed') return { status: 'failed' }
    if (state === 'landed') {
      // The first seal of a wallet stays. Should a second transaction of the same wallet land
      // too, the answer still names the one that is stored.
      const stored = await this.promises.save({ wallet, year: RECAP_YEAR, goal: ticket.goal, signature: ticket.signature, createdAt: this.now() })
      this.log('seal confirmed')
      return { status: 'sealed', signature: stored.signature }
    }
    return { status: (await this.rpc.blockHeight()) > ticket.lastValidBlockHeight ? 'expired' : 'pending' }
  }

  private mac(body: string): Buffer {
    return createHmac('sha256', this.secret).update(body).digest()
  }

  // The ticket is what the server would otherwise have to remember between prepare and confirm.
  // The app carries it, and the signature makes sure it comes back unchanged.
  private signTicket(ticket: Ticket): string {
    const body = Buffer.from(JSON.stringify(ticket)).toString('base64url')
    return `${body}.${this.mac(body).toString('base64url')}`
  }

  private readTicket(input: unknown): Ticket | null {
    if (typeof input !== 'string' || input.length > 2000) return null
    const [body, mac, more] = input.split('.')
    if (!body || !mac || more !== undefined) return null
    const given = Buffer.from(mac, 'base64url')
    const wanted = this.mac(body)
    if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return null
    try {
      const ticket = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Ticket
      const age = this.now() - ticket.createdAt
      return age >= 0 && age <= TICKET_TTL_MS ? ticket : null
    } catch {
      return null
    }
  }
}
