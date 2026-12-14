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
// - One live transaction per wallet (security check, 14 Dec): a wallet gets a new transaction
//   only once the one it was handed before has landed, failed or expired, so two of them can
//   never both land and cost two fees. Asked again while that one can still land, with the same
//   goal, the wallet gets the very same transaction back (a closed wallet tries again at once,
//   and no try is used); with another goal it waits until that one expired, about a minute.
// - Few questions to the Solana node (security check, 14 Dec): the block height is asked only
//   once a blockhash can have expired, and an answer is used again for a second.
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
// A blockhash is good for 150 blocks, at least a minute: before that a transaction cannot have
// expired, so the block height is not asked.
const NO_EXPIRY_MS = 60 * 1000
// How long an answer of the Solana node is used again, for every request of this server.
const ANSWER_KEEP_MS = 1000
// How long a wallet's place is held while its transaction is built. Building asks the node two
// questions, each with a time limit, so it is done well within this.
const BUILD_HOLD_MS = 30 * 1000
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

// The transaction a wallet was handed last, while its end is not known. Enough to build the
// same transaction again: the fee payer's signature of the same bytes is the same.
export interface LiveSeal {
  signature: string
  blockhash: string
  lastValidBlockHeight: number
  goal: string
  // When the blockhash was asked for, in ms.
  at: number
}

// What a wallet may do now. ok: build a transaction, a try is counted and the place is held.
// live: the transaction it was handed before may still land. busy: another request of this
// wallet is building one right now. limit: no tries left.
export type SealTake = { ok: true } | { live: LiveSeal } | { busy: true } | { limit: true }

export interface PromiseStore {
  // Stores the promise, unless this wallet has one for the year already: the first one stays.
  // Returns the one that is stored.
  save(promise: SealedPromise): Promise<SealedPromise>
  get(wallet: string, year: number): Promise<SealedPromise | null>
  // In one step (the row is locked when hosted): the live transaction if there is one, else
  // busy while the place is held, else limit, else one more try is counted and the place is
  // held for `holdMs`.
  take(wallet: string, tries: number, holdMs: number): Promise<SealTake>
  // Sets the live transaction (null: none) and frees the place. `giveBack`: the try is given
  // back, no transaction was built for it.
  put(wallet: string, live: LiveSeal | null, giveBack: boolean): Promise<void>
}

export class MemoryPromiseStore implements PromiseStore {
  private promises = new Map<string, SealedPromise>()
  private counts = new Map<string, number>()
  private lives = new Map<string, LiveSeal>()
  private holds = new Map<string, number>()
  private now: () => number

  constructor(now: () => number = Date.now) {
    this.now = now
  }

  async save(promise: SealedPromise) {
    const key = `${promise.wallet}|${promise.year}`
    if (!this.promises.has(key)) this.promises.set(key, { ...promise })
    return { ...this.promises.get(key)! }
  }

  async get(wallet: string, year: number) {
    const promise = this.promises.get(`${wallet}|${year}`)
    return promise ? { ...promise } : null
  }

  async take(wallet: string, tries: number, holdMs: number): Promise<SealTake> {
    const live = this.lives.get(wallet)
    if (live) return { live: { ...live } }
    if ((this.holds.get(wallet) ?? 0) > this.now()) return { busy: true }
    const used = this.counts.get(wallet) ?? 0
    if (used >= tries) return { limit: true }
    this.counts.set(wallet, used + 1)
    this.holds.set(wallet, this.now() + holdMs)
    return { ok: true }
  }

  async put(wallet: string, live: LiveSeal | null, giveBack: boolean) {
    if (live) this.lives.set(wallet, { ...live })
    else this.lives.delete(wallet)
    this.holds.delete(wallet)
    if (giveBack) this.counts.set(wallet, Math.max(0, (this.counts.get(wallet) ?? 0) - 1))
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
  // When the blockhash was asked for, in ms. A ticket from before 14 Dec has none: then createdAt.
  hashAt?: number
}

// busy: the transaction handed out before, with another goal, can still land (or another
// request of this wallet is building one): try again in a minute.
export type PrepareResult = { ok: true; transaction: string; ticket: string } | { ok: false; reason: 'bad_goal' | 'no_recap' | 'sealed' | 'limit' | 'empty' | 'off' | 'busy' }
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
  // Answers of the Solana node of the last second, the same for every request of this server.
  private answers = new Map<string, { at: number; value: Promise<unknown> }>()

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
    // Counted before anything is asked of the Solana node or signed. The transaction handed out
    // before is looked at first: at most one transaction of a wallet can land.
    let take = await this.promises.take(wallet, this.tries, BUILD_HOLD_MS)
    if ('live' in take) {
      const live = take.live
      let state: Awaited<ReturnType<Seals['liveState']>>
      try {
        state = await this.liveState(live)
      } catch (error) {
        this.log(`seal prepare failed: ${error instanceof Error ? error.message : 'unknown error'}`)
        return { ok: false, reason: 'off' }
      }
      if (state === 'landed') {
        await this.promises.save({ wallet, year: RECAP_YEAR, goal: live.goal, signature: live.signature, createdAt: this.now() })
        await this.promises.put(wallet, null, false)
        this.log('seal confirmed')
        return { ok: false, reason: 'sealed' }
      }
      if (state === 'pending') {
        if (live.goal !== goal) return { ok: false, reason: 'busy' }
        // The same transaction again: if the wallet sent it before, only one of the two lands.
        const again = this.feePayer.memoTransaction({ signer: wallet, blockhash: live.blockhash, memo: sealMemo(goal) })
        if (again.signature !== live.signature) return { ok: false, reason: 'busy' }
        this.log('seal prepared again')
        return { ok: true, transaction: Buffer.from(again.transaction).toString('base64'), ticket: this.signTicket({ wallet, goal, signature: live.signature, lastValidBlockHeight: live.lastValidBlockHeight, createdAt: this.now(), hashAt: live.at }) }
      }
      // It failed or expired: it can never land. A new one may be built.
      await this.promises.put(wallet, null, false)
      take = await this.promises.take(wallet, this.tries, BUILD_HOLD_MS)
    }
    if ('busy' in take || 'live' in take) return { ok: false, reason: 'busy' }
    if ('limit' in take) {
      this.log('seal refused: the wallet has no tries left')
      return { ok: false, reason: 'limit' }
    }
    // Nothing was built: the try is given back and the place freed.
    const giveBack = () => this.promises.put(wallet, null, true).catch(() => {})
    let latest: { blockhash: string; lastValidBlockHeight: number }
    const hashAt = this.now()
    try {
      const [balance, hash] = await Promise.all([this.rpc.balance(this.feePayer.address), this.rpc.latestBlockhash()])
      // An empty fee payer cannot pay: say so before the wallet opens for nothing.
      if (balance < MIN_BALANCE_LAMPORTS) {
        await giveBack()
        this.log('seal warning: the fee payer is out of SOL, sealing is paused')
        return { ok: false, reason: 'empty' }
      }
      if (balance < LOW_BALANCE_LAMPORTS) this.log(`seal warning: the fee payer is running low, about ${Math.floor((balance - MIN_BALANCE_LAMPORTS) / SEAL_FEE_LAMPORTS)} seals left`)
      latest = hash
    } catch (error) {
      await giveBack()
      this.log(`seal prepare failed: ${error instanceof Error ? error.message : 'unknown error'}`)
      return { ok: false, reason: 'off' }
    }
    const built = this.feePayer.memoTransaction({ signer: wallet, blockhash: latest.blockhash, memo: sealMemo(goal) })
    try {
      await this.promises.put(wallet, { signature: built.signature, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight, goal, at: hashAt }, false)
    } catch (error) {
      // Not handed out unless it is remembered: else a second one could be built while it lives.
      await giveBack()
      this.log(`seal prepare failed: ${error instanceof Error ? error.message : 'unknown error'}`)
      return { ok: false, reason: 'off' }
    }
    const ticket: Ticket = { wallet, goal, signature: built.signature, lastValidBlockHeight: latest.lastValidBlockHeight, createdAt: this.now(), hashAt }
    this.log('seal prepared')
    return { ok: true, transaction: Buffer.from(built.transaction).toString('base64'), ticket: this.signTicket(ticket) }
  }

  // Has the transaction of this ticket landed? Only then the promise is stored.
  // pending: not seen yet, it can still land. expired: its blockhash is too old, it can never
  // land. failed: it landed with an error (nothing was written).
  async confirm(wallet: string, ticketInput: unknown): Promise<ConfirmResult> {
    const ticket = this.readTicket(ticketInput)
    if (!ticket || ticket.wallet !== wallet) return { status: 'bad_ticket' }
    const state = await this.liveState({ signature: ticket.signature, lastValidBlockHeight: ticket.lastValidBlockHeight, at: ticket.hashAt ?? ticket.createdAt })
    if (state === 'failed' || state === 'expired' || state === 'pending') return { status: state }
    // The first seal of a wallet stays. Should a second transaction of the same wallet land too,
    // the answer still names the one that is stored.
    const stored = await this.promises.save({ wallet, year: RECAP_YEAR, goal: ticket.goal, signature: ticket.signature, createdAt: this.now() })
    this.log('seal confirmed')
    return { status: 'sealed', signature: stored.signature }
  }

  // How a transaction ended, or pending while it can still land. The block height is asked only
  // once the blockhash can have expired.
  private async liveState(live: Pick<LiveSeal, 'signature' | 'lastValidBlockHeight' | 'at'>): Promise<'landed' | 'failed' | 'expired' | 'pending'> {
    const state = await this.ask(`signature ${live.signature}`, () => this.rpc.signatureState(live.signature))
    if (state === 'landed' || state === 'failed') return state
    if (this.now() - live.at < NO_EXPIRY_MS) return 'pending'
    return (await this.ask('height', () => this.rpc.blockHeight())) > live.lastValidBlockHeight ? 'expired' : 'pending'
  }

  // The node's answer of the last second, or a new one. Requests at the same moment share one
  // question. A question that failed is not kept.
  private ask<T>(key: string, question: () => Promise<T>): Promise<T> {
    const now = this.now()
    const kept = this.answers.get(key)
    if (kept && now - kept.at < ANSWER_KEEP_MS) return kept.value as Promise<T>
    if (this.answers.size > 1000) for (const [old, answer] of this.answers) if (now - answer.at >= ANSWER_KEEP_MS) this.answers.delete(old)
    const value = question()
    this.answers.set(key, { at: now, value })
    value.catch(() => {
      if (this.answers.get(key)?.value === value) this.answers.delete(key)
    })
    return value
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
