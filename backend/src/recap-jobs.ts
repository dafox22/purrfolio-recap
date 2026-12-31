// The recap is computed on the server as a job. The phone only shows the job's state.
// Built so far: read the trades of every wallet, the bot rules, token facts, decisions, the
// "Not much data" gate and the story (src/story.ts).
//
// A job is worked on one wallet at a time and every finished wallet is saved. So when a hosted
// function runs out of time, the next poll from the phone carries on where it stopped.

import { createHmac, randomBytes } from 'node:crypto'
import { CallCapError, type CallCounter, type Coingecko } from './coingecko.ts'
import { OwnerBudget } from './owner-budget.ts'
import { toDecisions, type Decision } from './decisions.ts'
import { utcDay, type Job, type JobStatus, type JobStore, type Refusal } from './job-store.ts'
import { isPushToken, PUSH_DONE, PUSH_KEEP_MS, PUSH_READY, type PushSender } from './push.ts'
import type { Market, Moods } from './market.ts'
import { classifyToken, type DnaResult } from './dna.ts'
import { buildStory, firstBuys, STORY_VERSION, type Story } from './story.ts'
import { MIN_HOLDERS_TODAY } from './story-early.ts'
import type { HolderPoint, TokenInfos } from './token-info.ts'
import { keepToYearEnd, type Store } from './store.ts'
import { kindFinder, stillTrades, type Tokens } from './tokens.ts'
import { BotCapError, fetchWalletYear } from './trades.ts'

export type { Job, JobStatus } from './job-store.ts'

export const RECAP_YEAR = 2026
// Foxy, 8 Dec: under 10 trades or under 5 active days over all wallets together means no recap.
export const MIN_TRADES = 10
export const MIN_ACTIVE_DAYS = 5
// What is read once is not read again in the recap year (Foxy, 11 Dec; build notes section 23):
// - a recap of the same wallet set is reused to the end of the year,
// - the decisions of a wallet are kept to the end of the year, for every recap it is part of.
// So a recap shows a wallet as it was on the day it was first read. After the year both are
// kept for this long, as before.
const JOB_TTL_MS = 12 * 60 * 60 * 1000
const yearEnd = Date.UTC(RECAP_YEAR + 1, 0, 1)
const walletKey = (wallet: string) => `wallet:${RECAP_YEAR}:${wallet}`
// A wallet that broke a bot rule, kept to the end of the year so it is not read again (audit M1).
// Off unless keepBotVerdicts is set: it keeps a new fact about a wallet, which the privacy page
// has to name first (Foxy, 13 Dec: on only once the new privacy page is out).
const botKey = (wallet: string) => `bot:${RECAP_YEAR}:${wallet}`
// A job that has not ended: a phone may still wait for it.
const UNFINISHED = new Set<JobStatus>(['waiting', 'queued', 'running'])
// The push token that waits for a job (push.ts). Only the token: the job says whose it is.
const pushKey = (jobId: string) => `push:${jobId}`

// A wallet's year as it is kept: the rows read and the decisions made of them.
interface WalletYear {
  rows: number
  decisions: Decision[]
  // When the wallet was read, in ms: its trades are counted up to here. A record kept before
  // 14 Dec has none.
  readAt?: number
}

// The hard stops for Coingecko credits (Foxy, 10 Dec; build notes section 20). A recap that is
// stored already is always shown: these only stand before work that costs calls.
// One recap: no call past this many (Foxy, 13 Dec: 1,000, before 10,000). An ordinary recap
// takes a few dozen; the heaviest of 5,000 simulated recaps took 123. Past it the recap fails
// when its wallets cannot be read, or leaves out the DNA and "You were early".
export const JOB_MAX_CALLS = 1_000
// All recaps of a UTC day together (Foxy, 13 Dec: 125,000, before 40,000). A recap asked for after
// that is not refused: it waits for 00:00 UTC and starts then, in the order of asking (drain).
export const DAY_MAX_CALLS = 125_000
// The month (Foxy, 13 Dec). The plan gives 500,000 calls a month: past this no new recap starts
// and no waiting one either, while every stored recap is still shown.
export const MONTH_MAX_CALLS = 470_000
// One signed in wallet: new recaps per UTC day, and different added wallets for good.
export const OWNER_MAX_DAY_JOBS = 5
// One signed in wallet: Coingecko calls per UTC day over all its recaps, the remakes of a partial
// story included (Foxy, 13 Dec). Past it a new recap is refused as 'daily'; stored ones show.
export const OWNER_MAX_DAY_CALLS = 1_000
// Different wallets one signed in wallet may add: ten with a Seeker Genesis Token, none without
// (Foxy, 15 Dec; one before). Marks it added before keep working; only a new one is refused.
export const OWNER_MAX_ADDED_WALLETS = 10
export const OWNER_MAX_ADDED_WALLETS_NO_SEEKER = 0
// The example wallet the app offers on "Not much data" (mobile/constants/app-config.ts,
// exampleWallet). It is not counted as an added wallet (UI check T2, 14 Dec), so a wallet without
// a Seeker Genesis Token can still look at it. Its own recap is open to everyone (example below).
// It is one public wallet, read once and kept, so it adds no calls.
export const EXAMPLE_WALLET = 'AdcvkciZKEn3KtmVhohqfT5njJ9p3PFTubz1VXpJ8XfB'
// A signed in wallet without a Seeker Genesis Token starts a new recap only while the day's and
// the month's calls are under this share of the stops (security check, 14 Dec): new wallets cost
// nothing to make, a Seeker does, so a script with many new wallets can never use up the calls
// of the Seeker owners. Past it the recap waits for the next day, as at the full stop. A recap
// whose wallets were all read before is never held (AdmitLimits.keptKeys).
export const NO_SEEKER_SHARE = 0.6

// A new recap that was not started. The reason goes to the phone, which has a line for each.
export class RecapRefused extends Error {
  reason: Refusal
  constructor(reason: Refusal) {
    super(`recap refused: ${reason}`)
    this.reason = reason
  }
}
// A partial story (Story.partial) is made again at most this many times. When Coingecko keeps
// failing for one coin, the recap is then shown as it is, and opening it costs no call and no wait.
export const MAX_PARTIAL_TRIES = 3
// A running job that nobody touched for this long has lost its worker.
const STALE_MS = 30_000
const TOUCH_EVERY_MS = 10_000
// A worker starts no new wallet after this long. Hosted functions end at 300 s.
const WORK_BUDGET_MS = 200_000
// A job that was picked up this often keeps failing somewhere: give up.
const MAX_CLAIMS = 8
// A waiting job counts as in line while somebody touched it in this time: its worker (every
// 10 s) or the phone that asks for it. A job of an app that was closed drops out of the line.
const IN_LINE_MS = 60_000
const DAY_MS = 24 * 60 * 60 * 1000
// The place in line is counted in the job table. Every waiting phone asks every few seconds, so a
// count is kept this long per job in this process: one count serves several asks.
export const AHEAD_KEEP_MS = 5_000

// How long a phone should wait before it asks for its job again, by its place in line. Far back in
// line the place changes slowly, so asking less often loses nothing. Every step stays well under
// IN_LINE_MS (a job is in line while it is asked for) and STALE_MS (a job whose worker stopped is
// carried on by the next ask). Apps up to v3 ignore it and ask every 2 s.
export function nextPollMs(ahead: number | null): number {
  if (ahead === null || ahead < 10) return 2_000
  if (ahead < 50) return 4_000
  if (ahead < 200) return 7_000
  return 10_000
}

// The server carries on recaps that waited by itself (drain). It starts no new one after this long
// in one go, so the recaps it started can still finish within the function's 300 s.
const DRAIN_START_MS = 80_000
// After 00:00 UTC a waiting phone asks every 5 s for this long, then once a minute.
const WAKE_FAST_MS = 10 * 60_000
// How many waiting recaps one go works on side by side.
const DRAIN_LANES = 6

export interface RecapJobsOptions {
  coingecko: Coingecko
  tokens: Tokens
  store: JobStore
  // For the Fear & Greed index of a day. Without it the story has no market mood.
  market?: Market
  // For token categories and holders. Without it the story has no DNA and no "You were early".
  infos?: TokenInfos
  // The shared cache. With it a wallet is read from Coingecko once in the recap year.
  cache?: Store
  now?: () => number
  log?: (line: string) => void
  // Keys the marks that stand for added wallets, so the stored marks are not addresses.
  markSecret?: string
  // Hands background work to the host, so it may go on after the answer is sent.
  background?: (work: Promise<void>) => void
  workBudgetMs?: number
  // Keep "this wallet is a bot" to the end of the year (env KEEP_BOT_VERDICTS=1). Off by default.
  keepBotVerdicts?: boolean
  // Whether a wallet that was just read for this owner is kept in the shared cache. Always, when
  // left out. The web keeps no very big ones (web-stops.ts).
  mayKeep?: (owner: string, trades: number) => boolean
  // The Telegram alerts (alerts.ts). Told when the waiting line starts, and asked to look at the
  // counts as recaps start and end; they decide themselves how often they really look.
  alerts?: { check(): Promise<void>; queueStarted(): Promise<void> }
  // "Your Recap is ready" (push.ts). Without it, or without the cache, push is off.
  push?: PushSender
}

export class RecapJobs {
  private coingecko: Coingecko
  private tokens: Tokens
  private store: JobStore
  private market: Market | undefined
  private infos: TokenInfos | undefined
  private cache: Store | undefined
  private now: () => number
  private log: (line: string) => void
  private keepBotVerdicts: boolean
  private mayKeep: (owner: string, trades: number) => boolean
  private alerts: RecapJobsOptions['alerts']
  private push: PushSender | undefined
  // The place in line of jobs asked for in the last AHEAD_KEEP_MS (see ahead()).
  private aheadKept = new Map<string, { at: number; value: number }>()
  // The go of drain() that is running in this process, if any.
  private draining: Promise<'empty' | 'more' | 'month'> | null = null
  private background: (work: Promise<void>) => void
  private workBudgetMs: number
  private markSecret: string
  private working = new Set<Promise<void>>()

  constructor(options: RecapJobsOptions) {
    this.coingecko = options.coingecko
    this.tokens = options.tokens
    this.store = options.store
    this.market = options.market
    this.infos = options.infos
    this.cache = options.cache
    this.now = options.now ?? Date.now
    this.log = options.log ?? ((line) => console.log(line))
    this.background = options.background ?? (() => {})
    this.workBudgetMs = options.workBudgetMs ?? WORK_BUDGET_MS
    this.markSecret = options.markSecret ?? 'local'
    this.keepBotVerdicts = options.keepBotVerdicts ?? false
    this.mayKeep = options.mayKeep ?? (() => true)
    this.alerts = options.alerts
    this.push = options.cache ? options.push : undefined
  }

  // Whether the server can send "Your Recap is ready".
  get pushOn(): boolean {
    return this.push !== undefined
  }

  // Keeps a phone's push token for a job that is not done yet, so finish() can tell the phone
  // (build 9). One token per job: a new one takes the place of the old. A job that is done
  // already keeps nothing: the phone sees it at its next poll. 'off' without push.
  async registerPush(job: Job, token: string): Promise<'kept' | 'done' | 'off'> {
    if (!this.push || !this.cache) return 'off'
    if (!UNFINISHED.has(job.status)) return 'done'
    await this.cache.setMany([[pushKey(job.id), { token }]], PUSH_KEEP_MS)
    // The job may have ended while the token was kept: then nobody would take it. It goes now.
    const now = await this.store.get(job.id)
    if (!now || !UNFINISHED.has(now.status)) {
      await this.cache.take(pushKey(job.id)).catch(() => null)
      return 'done'
    }
    return 'kept'
  }

  // Tells the phone that waited for this job, once: the token is taken out of the cache in one
  // step, so two finishes never send two. Nothing here can stop or fail the recap: it is done
  // and stored before this runs, and every error ends in one log line with no token in it.
  private async notify(jobId: string, status: JobStatus | undefined) {
    if (!this.push || !this.cache) return
    try {
      const kept = await this.cache.take<{ token?: unknown }>(pushKey(jobId))
      if (!kept || !isPushToken(kept.token)) return
      // A failed recap has nothing to show: the phone says so when it is opened.
      if (status !== 'ready' && status !== 'not_enough_data' && status !== 'bot') return
      const result = await this.push.send(kept.token, status === 'ready' ? PUSH_READY : PUSH_DONE, jobId)
      this.log(`push ${result}`)
    } catch {
      this.log('push failed')
    }
  }

  // An alert runs beside the recap: whatever it does, the recap goes on.
  private alert(work: (alerts: NonNullable<RecapJobsOptions['alerts']>) => Promise<void>) {
    if (!this.alerts) return
    try {
      this.background(work(this.alerts).catch(() => {}))
    } catch {
      // An alert that throws at once is dropped too.
    }
  }

  // The same wallet set gets the same job to the end of the recap year, so opening the recap
  // again costs no calls. (The database keeps the newest finished recap of a set that long; the
  // other jobs go after two days and are then made again from the kept wallets.)
  // `seeker`: whether the signed in wallet holds a Seeker Genesis Token; unknown counts as yes.
  async start(owner: string, wallets: string[], timeZone: string, limits: { addedWallets?: number; seeker?: boolean } = {}): Promise<Job> {
    this.alert((alerts) => alerts.check())
    const key = `${[...wallets].sort().join(',')}|${timeZone}`
    const known = await this.store.findFresh(owner, key, this.now() < yearEnd ? 0 : this.now() - JOB_TTL_MS)
    // A story that missed a part because Coingecko failed is made again on the same job.
    if (known?.status === 'ready' && known.story?.version === STORY_VERSION && known.story.partial && (known.story.partialTries ?? 0) < MAX_PARTIAL_TRIES) {
      // Not with the day's calls of this wallet used up: the story is given as it is.
      const spent = await this.store.ownerCalls(owner, 0).catch(() => 0)
      if (spent >= OWNER_MAX_DAY_CALLS) return this.wake(known)
      return this.reopen(known)
    }
    // A recap stored by an older version of the story is computed again.
    if (known && (known.status !== 'ready' || known.story?.version === STORY_VERSION)) return this.wake(known)
    // A new job costs calls: the stops are asked first. The signed in wallet is not an added one.
    if ((await this.store.ownerCalls(owner, 0)) >= OWNER_MAX_DAY_CALLS) {
      this.log('recap refused: daily calls')
      throw new RecapRefused('daily')
    }
    const marks = wallets.filter((wallet) => wallet !== owner && wallet !== EXAMPLE_WALLET).map((wallet) => createHmac('sha256', this.markSecret).update(wallet).digest('hex').slice(0, 32))
    const share = limits.seeker === false ? NO_SEEKER_SHARE : 1
    const job: Job = {
      id: randomBytes(12).toString('hex'),
      owner,
      key,
      wallets,
      timeZone,
      status: 'queued',
      createdAt: this.now(),
      touchedAt: 0,
      claims: 0,
      done: 0,
      calls: 0,
      rows: 0,
    }
    // The job is stored by the admission itself when it is let in (JobStore.admit).
    const answer = await this.store.admit(job, marks, {
      maxMarks: limits.addedWallets ?? OWNER_MAX_ADDED_WALLETS,
      maxDayJobs: OWNER_MAX_DAY_JOBS,
      maxDayCalls: Math.floor(DAY_MAX_CALLS * share),
      maxMonthCalls: Math.floor(MONTH_MAX_CALLS * share),
      keptKeys: this.cache ? wallets.map(walletKey) : [],
    })
    if (answer !== 'ok' && answer !== 'wait') {
      this.log(`recap refused: ${answer}`)
      throw new RecapRefused(answer)
    }
    if (answer === 'wait') Object.assign(job, { status: 'waiting', runDay: utcDay(this.now() + DAY_MS) })
    if (answer === 'wait') {
      this.log('recap waits for the next day')
      this.alert((alerts) => alerts.queueStarted())
    } else this.spawn(job.id)
    return job
  }

  // The recap of the example wallet, the same one for everyone who asks, signed in or not (GET
  // /example). The example wallet is its own owner here, so the stops of one owner hold for all
  // of them together: at most OWNER_MAX_DAY_JOBS new jobs and OWNER_MAX_DAY_CALLS calls a day,
  // whoever asks and however often. One time zone, so there is one job.
  example(): Promise<Job> {
    return this.start(EXAMPLE_WALLET, [EXAMPLE_WALLET], 'UTC')
  }

  // What the phone is told about a waiting recap: when the day's calls come back (00:00 UTC of
  // its run day), its place among the waiting ones (null when it could not be read), and when to
  // ask again. Before the reset the phones ask once a minute, and spread over 20 s after it, so
  // they do not all come in the same second.
  async waiting(job: Job): Promise<{ resetAt: number; position: number | null; nextPollMs: number }> {
    const resetAt = Date.parse(`${job.runDay ?? utcDay(this.now() + DAY_MS)}T00:00:00Z`)
    let position: number | null = null
    try {
      position = await this.store.waitingPlace(job)
    } catch {
      this.log('the waiting place was not read')
    }
    const left = resetAt - this.now()
    const spread = 1_000 + (parseInt(job.id.slice(0, 6), 16) || 0) % 20_000
    // Past the start: often for the first minutes, while the waiting ones are started; once a
    // minute after that (the month's stop can hold them for days).
    const nextPollMs = left > 0 ? Math.min(60_000, left + spread) : -left < WAKE_FAST_MS ? 5_000 : 60_000
    return { resetAt, position, nextPollMs }
  }

  // Starts the recaps that waited for today, the first asked first, and carries on those of them
  // that stopped half way. Works for DRAIN_START_MS, then calls `more` if work may be left (the
  // host's scheduler chains another go), and resolves when the recaps it started are done.
  // Never more than one go per process. empty: nothing was left. month: the month's stop holds.
  async drain(options: { startMs?: number; lanes?: number; more?: () => Promise<unknown> } = {}): Promise<'empty' | 'more' | 'month'> {
    if (this.draining) return this.draining
    const run = this.drainOnce(options).finally(() => {
      this.draining = null
    })
    this.draining = run
    return run
  }

  private async drainOnce(options: { startMs?: number; lanes?: number; more?: () => Promise<unknown> }): Promise<'empty' | 'more' | 'month'> {
    const month = await this.store.addUsage({ recaps: 0, botHits: 0, calls: 0, ms: 0 })
    if (month.calls >= MONTH_MAX_CALLS) {
      this.log('waiting recaps held: the month stop holds')
      return 'month'
    }
    const started = this.now()
    const startMs = options.startMs ?? DRAIN_START_MS
    // The next go is asked for once, as soon as this one may start no more recaps, while the
    // recaps it started still finish.
    let asked: Promise<unknown> | null = null
    const askMore = () => {
      asked ??= (options.more?.() ?? Promise.resolve()).catch(() => this.log('the next go of waiting recaps was not asked for'))
    }
    let done = false
    const timer = setTimeout(() => {
      if (!done) askMore()
    }, startMs)
    timer.unref?.()
    const lane = async () => {
      for (;;) {
        if (this.now() - started > startMs) return askMore()
        // Recaps that stopped half way first: they were asked for before any that still waits.
        const [stalled] = await this.store.stalled(this.now() - STALE_MS, 1)
        const id = stalled ?? (await this.store.unwait())?.id
        if (!id) return
        await this.work(id).catch((error) => this.log(`recap worker stopped: ${error instanceof Error ? error.message : 'unknown error'}`))
      }
    }
    try {
      await Promise.all(Array.from({ length: options.lanes ?? DRAIN_LANES }, () => lane()))
    } finally {
      done = true
      clearTimeout(timer)
    }
    if (!asked) return 'empty'
    await asked
    return 'more'
  }

  // A waiting recap whose day has come is started by the next request that sees it, so a phone
  // that is open gets its recap without waiting for the scheduler.
  private kick(job: Job) {
    if (job.status !== 'waiting' || !job.runDay || job.runDay > utcDay(this.now()) || this.draining) return
    this.drainInBackground()
  }

  // drain() after the answer is sent (the host's scheduler asks for it, see routes.ts).
  drainInBackground(more?: () => Promise<unknown>) {
    const work = this.drain({ more }).then(
      (result) => this.log(`waiting recaps: ${result}`),
      (error) => this.log(`waiting recaps were not started: ${error instanceof Error ? error.message : 'unknown error'}`),
    )
    this.working.add(work)
    work.finally(() => this.working.delete(work))
    this.background(work)
  }

  // The job as it is now. Asking also wakes a job that lost its worker.
  async get(id: string): Promise<Job | null> {
    const job = await this.store.get(id)
    return job ? this.wake(job) : null
  }

  // The place of a job that is not finished: how many unfinished recaps were asked for before
  // it (0: nothing is ahead). The server has no strict line: recaps are computed side by side
  // and share one Coingecko limit, so the older ones are served first in effect. Null for a
  // finished job, and when the count could not be read (the phone then shows no place).
  async ahead(job: Job): Promise<number | null> {
    if (job.status !== 'queued' && job.status !== 'running') {
      this.aheadKept.delete(job.id)
      return null
    }
    const now = this.now()
    const kept = this.aheadKept.get(job.id)
    if (kept && now - kept.at < AHEAD_KEEP_MS && now >= kept.at) return kept.value
    try {
      const value = await this.store.ahead(job, now - IN_LINE_MS)
      if (this.aheadKept.size >= 10_000) {
        for (const [id, entry] of this.aheadKept) if (now - entry.at >= AHEAD_KEEP_MS) this.aheadKept.delete(id)
        if (this.aheadKept.size >= 10_000) this.aheadKept.clear()
      }
      this.aheadKept.set(job.id, { at: now, value })
      return value
    } catch {
      this.log('the place in line was not read')
      return null
    }
  }

  // Resolves when no work is running in this process. For tests.
  async idle(): Promise<void> {
    while (this.working.size > 0) await Promise.all(this.working)
  }

  // The job is not a new recap: it keeps its id and its created time, so the stops for credits
  // (admit, five new recaps a day) are not asked and it takes no place of the day. The wallets
  // come from the cache, so only the calls that failed last time are paid again. If two requests
  // come at once, one reopens the job and the other gets it as it then is.
  private async reopen(job: Job): Promise<Job> {
    if (await this.store.reopen(job.id)) {
      this.spawn(job.id)
      return { ...job, status: 'queued', done: 0, rows: 0, claims: 0, touchedAt: 0 }
    }
    return this.wake((await this.store.get(job.id)) ?? job)
  }

  private wake(job: Job): Job {
    this.kick(job)
    const unfinished = job.status === 'queued' || job.status === 'running'
    if (unfinished && job.touchedAt <= this.now() - STALE_MS) this.spawn(job.id)
    return job
  }

  private spawn(id: string) {
    const work = this.work(id).catch((error) => this.log(`recap worker stopped: ${error instanceof Error ? error.message : 'unknown error'}`))
    this.working.add(work)
    work.finally(() => this.working.delete(work))
    this.background(work)
  }

  private async work(id: string) {
    const job = await this.store.claim(id, this.now() - STALE_MS)
    // Somebody else is on it, or it is finished.
    if (!job) return
    const started = this.now()
    let counter: CallCounter = { calls: 0 }
    const spent = () => ({ calls: job.calls + counter.calls })
    // A job that was reopened to finish its story (reopen) still has its old story. If the new try
    // fails, that story is shown again as it was, and the next opening tries once more.
    // Every new try counts, whether it ends partial again or fails, so a coin that always fails
    // stops being asked for after MAX_PARTIAL_TRIES.
    const tries = job.story ? (job.story.partialTries ?? 0) + 1 : 0
    const unfinished: Partial<Job> = job.story ? { status: 'ready', story: { ...job.story, partialTries: tries } } : { status: 'failed' }
    if (job.claims > MAX_CLAIMS) {
      await this.finish(job, unfinished, started, counter.calls, 0)
      return
    }
    // The ceiling is the recap's own or what is left of its owner's day, the lower one: the day is
    // reserved in parts as the calls are made, and what was not used is given back when this
    // worker stops (owner-budget.ts). The database never stops the recap.
    const budget = new OwnerBudget({ store: this.store, owner: job.owner, limit: JOB_MAX_CALLS - job.calls, dayMax: OWNER_MAX_DAY_CALLS, log: this.log })
    counter = await budget.counter()
    // Shows other requests that this worker is alive.
    const touch = setInterval(() => void this.store.update(id, spent()).catch(() => {}), TOUCH_EVERY_MS)
    touch.unref?.()
    try {
      let rows = job.rows
      // When the wallets were read, the earliest of them: the recap counts the trades up to
      // there. The gate screen says this day ("This recap counts your trades until Dec 14"). A
      // wallet kept without its time counts as read when the job was made.
      let readAt = Infinity
      const readOf = (kept: WalletYear | 'bot' | null) => (kept && kept !== 'bot' && typeof kept.readAt === 'number' ? kept.readAt : job.createdAt)
      // The wallets an earlier worker of this job finished: their time is with the kept wallet.
      for (const wallet of job.wallets.slice(0, job.done)) readAt = Math.min(readAt, readOf(await this.keptWallet(wallet)))
      for (let index = job.done; index < job.wallets.length; index++) {
        // Every worker finishes at least one wallet, so a job always moves on.
        if (index > job.done && this.now() - started > this.workBudgetMs) {
          // Out of time: mark the job as free, the next poll carries on with this wallet.
          await this.store.update(id, { ...spent(), touchedAt: 0 })
          // The calls made so far count for the day now, not only when the job ends.
          await this.store.addUsage({ recaps: 0, botHits: 0, calls: counter.calls, ms: this.now() - started }).catch(() => this.log('usage was not saved'))
          return
        }
        const wallet = job.wallets[index]
        let decisions: Decision[] = []
        let walletRows = 0
        try {
          const kept = await this.keptWallet(wallet)
          if (kept === 'bot') throw new BotCapError()
          if (kept) {
            decisions = kept.decisions
            walletRows = kept.rows
            readAt = Math.min(readAt, readOf(kept))
          } else {
            const readNow = this.now()
            const trades = await fetchWalletYear(this.coingecko, wallet, RECAP_YEAR, readNow, counter)
            walletRows = trades.length
            if (trades.length > 0) {
              const addresses = [...new Set(trades.flatMap((trade) => [trade.fromToken, trade.toToken]))]
              const [facts, kinds] = await Promise.all([this.tokens.facts(addresses, counter), this.tokens.kinds(counter)])
              decisions = toDecisions(trades, kindFinder(facts, kinds))
            }
            if (this.mayKeep(job.owner, decisions.length)) await this.keepWallet(wallet, { rows: walletRows, decisions, readAt: readNow })
            readAt = Math.min(readAt, readNow)
          }
        } catch (error) {
          if (!(error instanceof BotCapError)) throw error
          await this.keepBot(wallet)
          await this.finish(job, { status: 'bot', botWallet: wallet }, started, counter.calls, 0)
          return
        }
        rows += walletRows
        await this.store.savePart(id, { index, rows: walletRows, decisions })
        await this.store.update(id, { ...spent(), rows, done: index + 1 })
      }
      const decisions = (await this.store.parts(id)).flatMap((part) => part.decisions).sort((a, b) => a.time - b.time)
      const summary = { trades: decisions.length, activeDays: countDays(decisions, job.timeZone), readAt: Number.isFinite(readAt) ? readAt : job.createdAt }
      const status = summary.trades < MIN_TRADES || summary.activeDays < MIN_ACTIVE_DAYS ? 'not_enough_data' : 'ready'
      const made = status === 'ready' ? await this.story(decisions, job.timeZone, counter) : undefined
      const story = made?.partial && tries > 0 ? { ...made, partialTries: tries } : made
      await this.finish(job, { status, summary, rows, story }, started, counter.calls, decisions.length)
    } catch (error) {
      // Reading the wallets and their tokens is the story itself: a recap that cannot finish it
      // within its ceiling fails, it is never told from a part of the year.
      this.log(`recap failed: ${error instanceof Error ? error.message : 'unknown error'}`)
      await this.finish(job, unfinished, started, counter.calls, 0)
    } finally {
      clearInterval(touch)
      await budget.settle(counter.calls)
    }
  }

  // A wallet that was read this year already, or 'bot' when it broke a bot rule this year (only
  // with keepBotVerdicts). A cache that cannot be read is a wallet not read.
  private async keptWallet(wallet: string): Promise<WalletYear | 'bot' | null> {
    if (!this.cache) return null
    try {
      const keys = this.keepBotVerdicts ? [walletKey(wallet), botKey(wallet)] : [walletKey(wallet)]
      const found = await this.cache.getMany<unknown>(keys)
      if (this.keepBotVerdicts && found.get(botKey(wallet)) === true) return 'bot'
      const kept = found.get(walletKey(wallet)) as WalletYear | undefined
      return kept && Array.isArray(kept.decisions) ? kept : null
    } catch {
      this.log('a kept wallet was not read')
      return null
    }
  }

  // Only with keepBotVerdicts. A verdict that could not be kept is found again the next time.
  private async keepBot(wallet: string) {
    if (!this.cache || !this.keepBotVerdicts) return
    try {
      await this.cache.setMany([[botKey(wallet), true]], keepToYearEnd(this.now(), RECAP_YEAR, JOB_TTL_MS))
    } catch {
      this.log('a bot verdict was not kept')
    }
  }

  // Only a wallet that was read to the end is kept. A wallet that could not be kept is read again.
  private async keepWallet(wallet: string, year: WalletYear) {
    if (!this.cache) return
    try {
      await this.cache.setMany([[walletKey(wallet), year]], keepToYearEnd(this.now(), RECAP_YEAR, JOB_TTL_MS))
    } catch {
      this.log('a wallet was not kept')
    }
  }

  // The token facts were fetched while the wallets were read, so they come from the cache here.
  private async story(decisions: Decision[], timeZone: string, counter: { calls: number }): Promise<Story> {
    const gaps: Gaps = { failed: false }
    const [kinds, moods] = await Promise.all([this.tokens.kinds(counter), this.moods(counter, gaps)])
    const traded = [...new Set(decisions.flatMap((decision) => [...decision.sold, ...decision.bought].map((leg) => leg.token)))]
    const facts = await this.tokens.facts(traded, counter)
    const base = {
      year: RECAP_YEAR,
      decisions,
      timeZone,
      symbolOf: (token: string) => facts.get(token)?.symbol ?? null,
      kindOf: kindFinder(facts, kinds),
      aliveOf: (token: string) => stillTrades(facts.get(token)),
    }
    const [taste, firstPrices] = await Promise.all([this.taste(traded, base, facts, counter, gaps), this.firstPrices(traded, base, facts, counter, gaps)])
    const story = buildStory({
      ...base,
      moods,
      now: Math.floor(this.now() / 1000),
      // The earliest date Coingecko has: the first price of a listed coin or its top pool today.
      // Both can only be later than the launch. (The story takes the first trade into account too.)
      // A listed coin whose first price is not known (it failed, or was left out at the ceiling
      // of calls) is left out: its top pool alone made an old coin "brand new" (the example
      // wallet's $PEPE of 2026, UI check L7, build 8). A coin with no price chart keeps its pool.
      launchOf: (token) => {
        const coinId = facts.get(token)?.coinId
        if (coinId && !firstPrices.has(coinId)) return null
        const dates = [facts.get(token)?.poolCreatedAt, coinId ? firstPrices.get(coinId) : null].filter((at): at is number => typeof at === 'number')
        return dates.length > 0 ? Math.min(...dates) : null
      },
      imageOf: (token) => facts.get(token)?.imageUrl ?? null,
      nameOf: (token) => facts.get(token)?.name ?? null,
      ...taste,
    })
    // A part that failed makes the story partial: it is made again when the recap is next opened.
    return gaps.failed ? { ...story, partial: true } : story
  }

  // Notes why a part of the story is missing. A part left out at the recap's ceiling of calls is
  // left out on purpose (build notes section 20); any other error is a failure of Coingecko or of
  // the cache, and the part is asked for again next time. "No data" (a token Coingecko does not
  // know answers 404) is not an error: it never comes here.
  private missed(gaps: Gaps, error: unknown, what: string) {
    if (error instanceof CallCapError) {
      this.log(`${what} were left out at the ceiling of calls`)
      return
    }
    gaps.failed = true
    this.log(`${what} were not loaded`)
  }

  // The slow part: categories of every traded token for the DNA, and the holders of the tokens
  // that could be "You were early". A recap is still a recap without them.
  private async taste(
    traded: string[],
    base: Parameters<typeof firstBuys>[0],
    facts: Awaited<ReturnType<Tokens['facts']>>,
    counter: { calls: number },
    gaps: Gaps,
  ): Promise<{ groupOf?: (token: string) => DnaResult; holdersOf?: (token: string) => { today: number | null; chart: HolderPoint[] } }> {
    if (!this.infos) return {}
    try {
      const tokens = traded.filter((token) => base.kindOf(token) === 'token')
      const coinIds = tokens.map((token) => facts.get(token)?.coinId).filter((id): id is string => !!id)
      const [infos, categories] = await Promise.all([this.infos.infos(tokens, counter), this.infos.categories(coinIds, counter)])
      const groups = new Map<string, DnaResult>()
      for (const token of tokens) {
        const coinId = facts.get(token)?.coinId
        groups.set(token, classifyToken({ address: token, onchainTags: infos.get(token)?.tags, coinCategories: coinId ? categories.get(coinId) : undefined }))
      }
      // Only tokens with enough holders today can be "You were early": the others need no chart.
      const candidates = [...firstBuys(base).keys()].filter((token) => (infos.get(token)?.holders ?? 0) >= MIN_HOLDERS_TODAY)
      const charts = await this.infos.holderCharts(candidates, counter)
      return {
        groupOf: (token) => groups.get(token) ?? 'other',
        holdersOf: (token) => ({ today: infos.get(token)?.holders ?? null, chart: charts.get(token) ?? [] }),
      }
    } catch (error) {
      this.missed(gaps, error, 'token categories and holders')
      return {}
    }
  }

  // When each traded listed coin was first priced, for crypto age. One call per coin, kept for
  // all users. Without it the age comes from the top pool alone, so a failure here makes the
  // story partial: a top pool is often years younger than the token ($PENGU).
  private async firstPrices(
    traded: string[],
    base: Parameters<typeof firstBuys>[0],
    facts: Awaited<ReturnType<Tokens['facts']>>,
    counter: { calls: number },
    gaps: Gaps,
  ): Promise<Map<string, number | null>> {
    if (!this.infos) return new Map()
    const coinIds = traded.filter((token) => base.kindOf(token) === 'token').map((token) => facts.get(token)?.coinId).filter((id): id is string => !!id)
    try {
      return await this.infos.firstPrices(coinIds, counter)
    } catch (error) {
      this.missed(gaps, error, 'first prices')
      if (!(error instanceof CallCapError)) return new Map()
      // At the ceiling of calls the prices in the cache still count: one read, no call. Before,
      // every listed coin was left out and the story was not made again (N2, build 10, Foxy, 14 Dec).
      try {
        return await this.infos.keptFirstPrices(coinIds)
      } catch {
        gaps.failed = true
        this.log('kept first prices were not read')
        return new Map()
      }
    }
  }

  // A recap is still a recap when the market mood cannot be loaded: its place stays empty until
  // the story is made again (Story.partial).
  private async moods(counter: { calls: number }, gaps: Gaps): Promise<Moods> {
    if (!this.market) return {}
    try {
      return await this.market.moods(RECAP_YEAR, counter)
    } catch (error) {
      this.missed(gaps, error, 'market moods')
      return {}
    }
  }

  private async finish(job: Job, patch: Partial<Job>, started: number, calls: number, decisions: number) {
    const ms = this.now() - started
    await this.store.update(job.id, { ...patch, calls: job.calls + calls })
    await this.store.dropParts(job.id)
    const failed = patch.status === 'failed'
    const bot = patch.status === 'bot'
    // A reopened job (it has its old story) was counted as a recap the first time.
    const again = job.story !== undefined
    // Log lines carry counts only, never an address.
    try {
      const month = await this.store.addUsage({ recaps: failed || again ? 0 : 1, botHits: bot ? 1 : 0, calls, ms })
      if (bot) this.log(`bot cap hit: ${month.botHits} of ${month.recaps} recaps this month`)
    } catch {
      this.log('usage was not saved')
    }
    const partial = patch.story?.partial ? ' partial' : ''
    this.log(`recap ${patch.status}${partial}${again ? ' again' : ''}: wallets=${job.wallets.length} calls=${job.calls + calls} rows=${patch.rows ?? job.rows} decisions=${decisions} ms=${ms}`)
    this.alert((alerts) => alerts.check())
    await this.notify(job.id, patch.status)
  }
}

// Whether a part of the story failed to load (Story.partial).
interface Gaps {
  failed: boolean
}

// Days with at least one decision, counted in the phone's time zone.
function countDays(decisions: { time: number }[], timeZone: string): number {
  const format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
  return new Set(decisions.map((decision) => format.format(decision.time * 1000))).size
}

// One spelling per time zone ("europe/prague" and "Europe/Prague" are the same recap).
export function canonicalTimeZone(value: unknown): string | null {
  return isTimeZone(value) ? new Intl.DateTimeFormat('en-CA', { timeZone: value }).resolvedOptions().timeZone : null
}

export function isTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 64) return false
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: value })
    return true
  } catch {
    return false
  }
}
