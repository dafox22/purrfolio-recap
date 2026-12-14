// Where recap jobs live. A hosted function does not stay alive between requests, so a job is a
// record that any request can read and carry on. In memory for local runs and tests, in Supabase
// when hosted (src/supabase.ts).

import type { Decision } from './decisions.ts'
import type { Story } from './story.ts'
import type { AlertCounts } from './alerts.ts'
import type { Store } from './store.ts'

// waiting: asked for when the day's Coingecko calls were used up. It starts after 00:00 UTC of its
// run day (runDay), in the order the waiting recaps were asked for (RecapJobs.drain).
export type JobStatus = 'waiting' | 'queued' | 'running' | 'ready' | 'not_enough_data' | 'bot' | 'failed'

export interface Job {
  id: string
  owner: string
  // The wallet set and the time zone: the same key means the same recap.
  key: string
  wallets: string[]
  timeZone: string
  status: JobStatus
  createdAt: number
  // When a worker last touched the job. A running job that was not touched for a while has lost
  // its worker (the function ended) and may be picked up by the next request.
  touchedAt: number
  // How many times a worker picked the job up.
  claims: number
  // How many wallets are finished.
  done: number
  calls: number
  rows: number
  // trades: decisions of the year (dust, staking moves and stable swaps left out, a DCA is one).
  // activeDays: days with a decision, in the phone's time zone.
  // readAt: when the wallets were read, in ms, the earliest of them (jobs from 14 Dec). The
  // trades are counted up to there. It lives in here because the summary is stored as it is.
  summary?: { trades: number; activeDays: number; readAt?: number }
  // Filled when the status is bot: the wallet that broke a bot rule.
  botWallet?: string
  // Filled when the status is ready: what the story screens show.
  story?: Story
  // Only for a recap that had to wait (status waiting, and after it started): the UTC day it runs
  // on, as 2026-12-14. It counts for that day's recaps of its owner, not for the day it was asked.
  // Such a recap is carried on by the server alone, also when nobody asks for it any more.
  runDay?: string
}

// The finished work on one wallet of a job, saved so a later worker does not repeat it.
export interface JobPart {
  index: number
  rows: number
  decisions: Decision[]
}

export interface Usage {
  recaps: number
  botHits: number
  calls: number
  ms: number
}

// Why a new recap was refused. busy: the month's budget of Coingecko calls is used up (since
// 13 Dec; before, the day's: a recap asked for after the day's budget now waits for the next day).
// daily: this wallet started its recaps of the day. wallets: this wallet added more different
// wallets than one wallet may.
export type Refusal = 'busy' | 'daily' | 'wallets'

// ok: start now. wait: the day's calls are used up, the recap waits for the next UTC day.
export type Admission = 'ok' | 'wait'

export interface AdmitLimits {
  maxMarks: number
  maxDayJobs: number
  maxDayCalls: number
  maxMonthCalls: number
  // The shared cache keys of the recap's wallets. When every one of them is kept (the wallets
  // were read this year), the recap costs almost no calls: the day's and the month's stops do
  // not hold it (security check, 14 Dec).
  keptKeys?: string[]
}

// The UTC day of a time, as 2026-12-14.
export const utcDay = (time: number) => new Date(time).toISOString().slice(0, 10)
const nextDay = (day: string) => utcDay(Date.parse(`${day}T00:00:00Z`) + 24 * 60 * 60 * 1000)

export interface JobStore {
  // Asked for a new job, and it is stored in the same step when the answer is ok or wait (as
  // waiting, with its run day, for wait): two requests at once cannot both take the owner's last
  // place of the day (security check, 14 Dec). `marks` stand for the wallets the owner added
  // (never the addresses themselves); when the answer is ok or wait they are remembered for the
  // owner. 'wallets' only when the request brings a new mark and the owner's marks would pass
  // maxMarks. A recap counts for the owner's day it runs on: today, or tomorrow when it waits.
  admit(job: Job, marks: string[], limits: AdmitLimits): Promise<Admission | Refusal>
  create(job: Job): Promise<void>
  get(id: string): Promise<Job | null>
  // The newest job of this owner for this key that did not fail and is not older than `since`.
  findFresh(owner: string, key: string, since: number): Promise<Job | null>
  // Takes a queued or running job that nobody touched since `staleBefore`. Only one caller gets it.
  claim(id: string, staleBefore: number): Promise<Job | null>
  update(id: string, patch: Partial<Job>): Promise<void>
  // Puts a ready job back in line to be worked on again (its story missed a part because
  // Coingecko failed): queued, no wallet done, no claim, free to take. Only when it is still ready,
  // so of two requests at once only one gets true. The job keeps its id and its created time, so
  // it takes no new place of the owner's day. Its old story stays until a new one is written.
  reopen(id: string): Promise<boolean>
  // How many other jobs are in line before this one: queued or running, created earlier, and
  // touched since `aliveSince` (a job nobody works on or asks for any more is not in line).
  // Only a number leaves the store, never anything of another job.
  ahead(job: Job, aliveSince: number): Promise<number>
  // The place of a waiting job among the waiting jobs, 1 for the first: they start in the order
  // they were asked for. Only a number leaves the store.
  waitingPlace(job: Job): Promise<number>
  // Takes the waiting job that was asked for first, of those whose run day has come, and puts it
  // in line (queued, free to take). Only one caller gets it. Null when none is waiting.
  unwait(): Promise<Job | null>
  // Recaps that waited and stopped half way (their worker's time ran out or the function ended):
  // queued or running, not touched since `staleBefore`. The oldest first, at most `limit`.
  stalled(staleBefore: number, limit: number): Promise<string[]>
  savePart(id: string, part: JobPart): Promise<void>
  parts(id: string): Promise<JobPart[]>
  dropParts(id: string): Promise<void>
  // Adds to this month's usage and returns the month's totals.
  addUsage(usage: Usage): Promise<Usage>
  // Adds Coingecko calls to what this signed in wallet spent today (UTC) and returns today's
  // total; with 0 only reads it. Kept for three days (daily_cleanup).
  ownerCalls(owner: string, add: number): Promise<number>
  // Reserves up to `want` calls of this wallet's day (UTC), never past `max` for the day, in one
  // step. Returns the day it reserved on and how many it got (0 when the day is used up).
  ownerReserve(owner: string, want: number, max: number): Promise<{ day: string; granted: number }>
  // Gives back calls reserved on `day` and not used.
  ownerRelease(owner: string, day: string, calls: number): Promise<void>
  // Numbers for the alerts (alerts.ts), nothing else: calls today and this month, signed in
  // wallets past `ownerMax` calls today that spent in the last hour, accounts whose first recap
  // was asked for in the last hour, and recaps asked for in the last hour (all, and failed).
  alertCounts(ownerMax: number): Promise<AlertCounts>
}

// Waiting recaps go in the order they were asked for; the id decides between two of the same moment.
const before = (a: Job, b: Job) => a.createdAt < b.createdAt || (a.createdAt === b.createdAt && a.id < b.id)

export class MemoryJobStore implements JobStore {
  private now: () => number
  private jobs = new Map<string, Job>()
  private partsOf = new Map<string, JobPart[]>()
  // Usage per UTC day, as in the database.
  private usage = new Map<string, Usage>()
  private marksOf = new Map<string, Set<string>>()
  // Calls per signed in wallet and UTC day, as `owner|2026-12-14`, and when they last grew.
  private spentOf = new Map<string, number>()
  private spentAt = new Map<string, number>()
  // The shared cache, to know whether a recap's wallets are kept. Without it none is.
  private cache: Store | undefined

  constructor(now: () => number = Date.now, cache?: Store) {
    this.now = now
    this.cache = cache
  }

  private day() {
    return new Date(this.now()).toISOString().slice(0, 10)
  }

  private month(): Usage {
    const total: Usage = { recaps: 0, botHits: 0, calls: 0, ms: 0 }
    for (const [day, usage] of this.usage) {
      if (day.slice(0, 7) !== this.day().slice(0, 7)) continue
      total.recaps += usage.recaps
      total.botHits += usage.botHits
      total.calls += usage.calls
      total.ms += usage.ms
    }
    return total
  }

  async admit(job: Job, marks: string[], limits: AdmitLimits) {
    const owner = job.owner
    const keys = [...new Set(limits.keptKeys ?? [])]
    // A cache that cannot be read keeps no wallet.
    const kept = keys.length > 0 && this.cache !== undefined && (await this.cache.getMany(keys).catch(() => new Map())).size === keys.length
    if (!kept && this.month().calls >= limits.maxMonthCalls) return 'busy' as const
    const runDay = !kept && (this.usage.get(this.day())?.calls ?? 0) >= limits.maxDayCalls ? nextDay(this.day()) : this.day()
    let dayJobs = 0
    // A job that failed after only a few calls (Coingecko was down) does not take a place.
    for (const job of this.jobs.values()) if (job.owner === owner && (job.runDay ?? utcDay(job.createdAt)) === runDay && (job.status !== 'failed' || job.calls >= 200)) dayJobs++
    if (dayJobs >= limits.maxDayJobs) return 'daily' as const
    const known = this.marksOf.get(owner) ?? new Set<string>()
    // Only a new mark past the number is refused: the wallets added before keep working.
    const after = new Set([...known, ...marks]).size
    if (after > limits.maxMarks && after > known.size) return 'wallets' as const
    for (const mark of marks) known.add(mark)
    this.marksOf.set(owner, known)
    const waits = runDay !== this.day()
    this.jobs.set(job.id, waits ? { ...job, status: 'waiting', runDay } : { ...job })
    return waits ? ('wait' as const) : ('ok' as const)
  }

  async create(job: Job) {
    this.jobs.set(job.id, { ...job })
  }

  async get(id: string) {
    const job = this.jobs.get(id)
    return job ? { ...job } : null
  }

  async findFresh(owner: string, key: string, since: number) {
    let best: Job | null = null
    for (const job of this.jobs.values()) {
      if (job.owner !== owner || job.key !== key || job.status === 'failed' || job.createdAt < since) continue
      if (!best || job.createdAt >= best.createdAt) best = job
    }
    return best ? { ...best } : null
  }

  async claim(id: string, staleBefore: number) {
    const job = this.jobs.get(id)
    if (!job || (job.status !== 'queued' && job.status !== 'running') || job.touchedAt > staleBefore) return null
    job.status = 'running'
    job.touchedAt = this.now()
    job.claims++
    return { ...job }
  }

  async update(id: string, patch: Partial<Job>) {
    const job = this.jobs.get(id)
    if (job) Object.assign(job, { touchedAt: this.now() }, patch)
  }

  async reopen(id: string) {
    const job = this.jobs.get(id)
    if (!job || job.status !== 'ready') return false
    Object.assign(job, { status: 'queued', done: 0, rows: 0, claims: 0, touchedAt: 0 })
    return true
  }

  async ahead(job: Job, aliveSince: number) {
    let count = 0
    for (const other of this.jobs.values()) {
      if (other.id === job.id || (other.status !== 'queued' && other.status !== 'running')) continue
      if (other.createdAt < job.createdAt && other.touchedAt >= aliveSince) count++
    }
    return count
  }

  async waitingPlace(job: Job) {
    let place = 1
    for (const other of this.jobs.values()) if (other.status === 'waiting' && before(other, job)) place++
    return place
  }

  async unwait() {
    let first: Job | null = null
    for (const job of this.jobs.values()) {
      if (job.status !== 'waiting' || !job.runDay || job.runDay > this.day()) continue
      if (!first || before(job, first)) first = job
    }
    if (!first) return null
    Object.assign(first, { status: 'queued', touchedAt: 0 })
    return { ...first }
  }

  async stalled(staleBefore: number, limit: number) {
    return [...this.jobs.values()]
      .filter((job) => job.runDay && (job.status === 'queued' || job.status === 'running') && job.touchedAt <= staleBefore)
      .sort((a, b) => (before(a, b) ? -1 : 1))
      .slice(0, limit)
      .map((job) => job.id)
  }

  async savePart(id: string, part: JobPart) {
    const parts = (this.partsOf.get(id) ?? []).filter((item) => item.index !== part.index)
    parts.push(part)
    this.partsOf.set(id, parts)
  }

  async parts(id: string) {
    return [...(this.partsOf.get(id) ?? [])].sort((a, b) => a.index - b.index)
  }

  async dropParts(id: string) {
    this.partsOf.delete(id)
  }

  async ownerCalls(owner: string, add: number) {
    const key = `${owner}|${this.day()}`
    const total = (this.spentOf.get(key) ?? 0) + Math.max(0, add)
    if (add > 0) {
      this.spentOf.set(key, total)
      this.spentAt.set(key, this.now())
    }
    return total
  }

  async ownerReserve(owner: string, want: number, max: number) {
    const day = this.day()
    const key = `${owner}|${day}`
    const have = this.spentOf.get(key) ?? 0
    const granted = Math.max(0, Math.min(Math.max(0, want), max - have))
    if (granted > 0) {
      this.spentOf.set(key, have + granted)
      this.spentAt.set(key, this.now())
    }
    return { day, granted }
  }

  async ownerRelease(owner: string, day: string, calls: number) {
    const key = `${owner}|${day}`
    const have = this.spentOf.get(key)
    if (have !== undefined) this.spentOf.set(key, Math.max(0, have - Math.max(0, calls)))
  }

  async alertCounts(ownerMax: number) {
    const hourAgo = this.now() - 60 * 60 * 1000
    let ownersSpent = 0
    for (const [key, calls] of this.spentOf) if (key.endsWith(`|${this.day()}`) && calls >= ownerMax && (this.spentAt.get(key) ?? 0) > hourAgo) ownersSpent++
    const first = new Map<string, number>()
    for (const job of this.jobs.values()) first.set(job.owner, Math.min(first.get(job.owner) ?? Infinity, job.createdAt))
    const recent = [...this.jobs.values()].filter((job) => job.createdAt > hourAgo)
    return {
      dayCalls: this.usage.get(this.day())?.calls ?? 0,
      monthCalls: this.month().calls,
      ownersSpent,
      newOwners: [...first.values()].filter((at) => at > hourAgo).length,
      created: recent.length,
      failed: recent.filter((job) => job.status === 'failed').length,
    }
  }

  async addUsage(usage: Usage) {
    const today = this.usage.get(this.day()) ?? { recaps: 0, botHits: 0, calls: 0, ms: 0 }
    today.recaps += usage.recaps
    today.botHits += usage.botHits
    today.calls += usage.calls
    today.ms += usage.ms
    this.usage.set(this.day(), today)
    return this.month()
  }
}
