// The steps of sealing a goal onchain, with nothing of React or the wallet in them, so they can
// be tested alone (seal-flow.test.ts). See seal.ts for what a seal is.
//   prepare  the backend hands out the transaction, signed by our fee payer, and a ticket
//   send     the wallet adds its signature and sends it
//   confirm  the backend says how the transaction of the ticket ended

export interface Sealed {
  goal: string
  signature: string
}

// A transaction that went to the wallet and whose end is not known yet.
export interface OpenSeal {
  ticket: string
  goal: string
}

// wallet: from the tap until the wallet is done. sealing: waiting for Solana to confirm.
export type SealPhase = 'idle' | 'wallet' | 'sealing'
// closed: the user closed or declined in the wallet. failed: nothing landed. limit: the wallet
// has no tries left. empty: our fee payer is out of SOL, so nothing can be sealed right now.
// slow: the wallet sent it, but nobody could say yet whether it landed.
export type SealError = 'closed' | 'failed' | 'limit' | 'empty' | 'slow' | 'busy'

type Confirm = (ticket: string) => Promise<{ status: 'sealed' | 'pending' | 'expired' | 'failed'; signature?: string }>

export const CHECK_EVERY_MS = 1500
// After the wallet said it sent the transaction: a blockhash lives about a minute and a half,
// so by then the answer is yes or never.
export const SENT_WAIT_MS = 120_000
// After the wallet reported an error the transaction most likely never left. A short look all
// the same: a wallet session that broke off may have sent it before it broke.
export const ERROR_WAIT_MS = 2000

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const statusOf = (error: unknown) => (error as { status?: number } | null)?.status
const reasonOf = (error: unknown) => (error as { reason?: string | null } | null)?.reason
const codeOf = (error: unknown) => (error as { code?: string } | null)?.code

// What a wallet answers when the user closed it or said no. Not an error: a choice.
const CLOSED = ['cancelled', 'request-declined', 'authorization-declined']
// What the Seed Vault wallet of the Seeker answers when its sheet is closed (seen on 10 Dec):
// the session broke off. The same answer can come after the wallet sent the transaction, so it
// is not taken as a plain "closed": the backend is asked first, and the ticket is kept.
const BROKE_OFF = 'session-closed'

// Asks the backend until it knows how the transaction ended, or until the time is up.
// unknown: it may still land.
export async function settle(
  confirm: Confirm,
  ticket: string,
  forMs: number,
  clock: { now: () => number; wait: (ms: number) => Promise<void> } = { now: Date.now, wait: pause },
): Promise<{ status: 'sealed'; signature: string } | { status: 'failed' | 'expired' | 'unknown' }> {
  const until = clock.now() + forMs
  for (;;) {
    try {
      const answer = await confirm(ticket)
      if (answer.status === 'sealed' && answer.signature) return { status: 'sealed', signature: answer.signature }
      if (answer.status === 'failed' || answer.status === 'expired') return { status: answer.status }
    } catch (error) {
      // A ticket the server does not take will never be confirmed.
      if (statusOf(error) === 400) return { status: 'failed' }
    }
    if (clock.now() + CHECK_EVERY_MS > until) return { status: 'unknown' }
    await clock.wait(CHECK_EVERY_MS)
  }
}

export interface SealRun {
  goal: string
  // A transaction from an earlier try whose end is not known.
  before: OpenSeal | null
  prepare: (goal: string) => Promise<{ transaction: string; ticket: string }>
  confirm: Confirm
  // Rejects with a `code` when the wallet did not send.
  send: (transaction: string) => Promise<unknown>
  // The wallet is done, now Solana has to confirm.
  onSealing?: () => void
  clock?: { now: () => number; wait: (ms: number) => Promise<void> }
}

// `open`: what to remember for the next try, when the end is still not known.
// taken: the server says this wallet has sealed a goal before. A wallet seals once.
export type SealEnd = { sealed: Sealed; error: null; open: null } | { sealed: null; error: SealError | 'taken'; open: OpenSeal | null }

export async function runSeal(run: SealRun): Promise<SealEnd> {
  const { goal, before, clock } = run
  const done = (signature: string): SealEnd => ({ sealed: { goal, signature }, error: null, open: null })
  let open: OpenSeal | null = before
  try {
    // A transaction from a moment ago may have landed after all: look before a second one.
    if (before?.goal === goal) {
      const earlier = await settle(run.confirm, before.ticket, 0, clock)
      if (earlier.status === 'sealed') return done(earlier.signature)
    }
    const prepared = await run.prepare(goal)
    open = { ticket: prepared.ticket, goal }
    let sent = true
    let brokeOff = false
    try {
      await run.send(prepared.transaction)
    } catch (walletError) {
      // Closed or declined: nothing was signed, so nothing can land.
      if (CLOSED.includes(codeOf(walletError) ?? '')) return { sealed: null, error: 'closed', open: null }
      if (__DEV__) console.log(`seal: the wallet answered ${codeOf(walletError) ?? 'an unknown error'}`)
      brokeOff = codeOf(walletError) === BROKE_OFF
      sent = false
    }
    // "Sealing your goal" is said only when the wallet said it sent something.
    if (sent) run.onSealing?.()
    const end = await settle(run.confirm, prepared.ticket, sent ? SENT_WAIT_MS : ERROR_WAIT_MS, clock)
    if (end.status === 'sealed') return done(end.signature)
    // A session that broke off with nothing on Solana: the wallet was closed. "Not sealed yet"
    // is true either way, and the ticket is kept for one more look.
    if (end.status === 'unknown') return { sealed: null, error: sent ? 'slow' : brokeOff ? 'closed' : 'failed', open }
    return { sealed: null, error: brokeOff && end.status === 'expired' ? 'closed' : 'failed', open: null }
  } catch (failure) {
    // The server refused before anything was signed: nothing went to the wallet.
    if (statusOf(failure) === 409) return { sealed: null, error: 'taken', open: null }
    if (reasonOf(failure) === 'empty') return { sealed: null, error: 'empty', open }
    // 423: the wallet's last try is still open on Solana, for at most about a minute (UI check T6).
    if (statusOf(failure) === 423) return { sealed: null, error: 'busy', open }
    return { sealed: null, error: statusOf(failure) === 429 ? 'limit' : 'failed', open }
  }
}
