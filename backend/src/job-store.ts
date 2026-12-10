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

export interface JobStore {
  create(job: Job): Promise<void>
  get(id: string): Promise<Job | null>
  // The newest job of this owner for this key that did not fail and is not older than `since`.
  findFresh(owner: string, key: string, since: number): Promise<Job | null>
  // Takes a queued or running job that nobody touched since `staleBefore`. Only one caller gets it.
  claim(id: string, staleBefore: number): Promise<Job | null>
  update(id: string, patch: Partial<Job>): Promise<void>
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
  private usage: Usage = { recaps: 0, botHits: 0, calls: 0, ms: 0 }

  constructor(now: () => number = Date.now) {
    this.now = now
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
    this.usage.recaps += usage.recaps
    this.usage.botHits += usage.botHits
    this.usage.calls += usage.calls
    this.usage.ms += usage.ms
    return { ...this.usage }
  }
}
