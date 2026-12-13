// Where recap jobs live. A hosted function does not stay alive between requests, so a job is a
// record that any request can read and carry on. In memory for local runs and tests, in Supabase
// when hosted (src/supabase.ts).

import type { Decision } from './decisions.ts'
import type { Story } from './story.ts'

export type JobStatus = 'queued' | 'running' | 'ready' | 'not_enough_data' | 'bot' | 'failed'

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
  summary?: { trades: number; activeDays: number }
  // Filled when the status is bot: the wallet that broke a bot rule.
  botWallet?: string
  // Filled when the status is ready: what the story screens show.
  story?: Story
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

// Why a new recap was refused. busy: the day's budget of Coingecko calls is used up. daily: this wallet started its recaps of the day. wallets: this wallet added more
// different wallets than one wallet may.
export type Refusal = 'busy' | 'daily' | 'wallets'

export interface AdmitLimits {
  maxMarks: number
  maxDayJobs: number
  maxDayCalls: number
}

export interface JobStore {
  // Asked before a new job is made. `marks` stand for the wallets the owner added (never the
  // addresses themselves). When the answer is ok, the marks are remembered for the owner.
  admit(owner: string, marks: string[], limits: AdmitLimits): Promise<'ok' | Refusal>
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
  savePart(id: string, part: JobPart): Promise<void>
  parts(id: string): Promise<JobPart[]>
  dropParts(id: string): Promise<void>
  // Adds to this month's usage and returns the month's totals.
  addUsage(usage: Usage): Promise<Usage>
}

export class MemoryJobStore implements JobStore {
  private now: () => number
  private jobs = new Map<string, Job>()
  private partsOf = new Map<string, JobPart[]>()
  // Usage per UTC day, as in the database.
  private usage = new Map<string, Usage>()
  private marksOf = new Map<string, Set<string>>()

  constructor(now: () => number = Date.now) {
    this.now = now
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

  async admit(owner: string, marks: string[], limits: AdmitLimits) {
    if ((this.usage.get(this.day())?.calls ?? 0) >= limits.maxDayCalls) return 'busy' as const
    const dayStart = Date.parse(`${this.day()}T00:00:00Z`)
    let dayJobs = 0
    // A job that failed after only a few calls (Coingecko was down) does not take a place.
    for (const job of this.jobs.values()) if (job.owner === owner && job.createdAt >= dayStart && (job.status !== 'failed' || job.calls >= 200)) dayJobs++
    if (dayJobs >= limits.maxDayJobs) return 'daily' as const
    const known = this.marksOf.get(owner) ?? new Set<string>()
    if (new Set([...known, ...marks]).size > limits.maxMarks) return 'wallets' as const
    for (const mark of marks) known.add(mark)
    this.marksOf.set(owner, known)
    return 'ok' as const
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
