// The recap is computed on the server as a job in a queue. The phone only shows the job's state.
// Built so far: read the trades of every wallet, the bot cap, token facts, decisions and the
// "Not much data" gate. Jobs live in memory for now; stored recaps come with the hosted version.

import { randomBytes } from 'node:crypto'
import type { Coingecko } from './coingecko.ts'
import { toDecisions, type Decision } from './decisions.ts'
import { kindFinder, type TokenFacts, type Tokens } from './tokens.ts'
import { BotCapError, fetchWalletYear, type Trade } from './trades.ts'

export const RECAP_YEAR = 2026
// Foxy, 8 Dec: under 10 trades or under 5 active days over all wallets together means no recap.
export const MIN_TRADES = 10
export const MIN_ACTIVE_DAYS = 5
const JOB_TTL_MS = 12 * 60 * 60 * 1000

export type JobStatus = 'queued' | 'running' | 'ready' | 'not_enough_data' | 'bot' | 'failed'

export interface Job {
  id: string
  owner: string
  key: string
  wallets: string[]
  timeZone: string
  status: JobStatus
  createdAt: number
  calls: number
  // Filled when the status is ready or not_enough_data.
  // trades: decisions of the year (dust, staking moves and stable swaps left out, a DCA is one).
  // activeDays: days with a decision, in the phone's time zone.
  summary?: { trades: number; activeDays: number }
  // Filled when the status is bot: the wallet that hit the cap.
  botWallet?: string
  rows?: number
  decisions?: Decision[]
  tokens?: Map<string, TokenFacts>
}

export interface RecapJobsOptions {
  coingecko: Coingecko
  tokens: Tokens
  now?: () => number
  maxRunning?: number
  log?: (line: string) => void
}

export class RecapJobs {
  private coingecko: Coingecko
  private tokens: Tokens
  private now: () => number
  private maxRunning: number
  private log: (line: string) => void
  private jobs = new Map<string, Job>()
  private byKey = new Map<string, string>()
  private queue: Job[] = []
  private running = 0
  // How often the bot cap is hit, against all finished recaps. No addresses.
  stats = { finished: 0, botCapHits: 0 }

  constructor(options: RecapJobsOptions) {
    this.coingecko = options.coingecko
    this.tokens = options.tokens
    this.now = options.now ?? Date.now
    this.maxRunning = options.maxRunning ?? 2
    this.log = options.log ?? ((line) => console.log(line))
  }

  // The same wallet set gets the same job while it is fresh, so a second tap costs no calls.
  start(owner: string, wallets: string[], timeZone: string): Job {
    this.forgetOld()
    const key = `${[...wallets].sort().join(',')}|${timeZone}`
    const known = this.jobs.get(this.byKey.get(key) ?? '')
    if (known && known.status !== 'failed' && known.owner === owner) return known
    const job: Job = {
      id: randomBytes(12).toString('hex'),
      owner,
      key,
      wallets,
      timeZone,
      status: 'queued',
      createdAt: this.now(),
      calls: 0,
    }
    this.jobs.set(job.id, job)
    this.byKey.set(key, job.id)
    this.queue.push(job)
    this.pump()
    return job
  }

  get(id: string): Job | undefined {
    return this.jobs.get(id)
  }

  // Resolves when no job is queued or running. For tests.
  async idle(): Promise<void> {
    while (this.running > 0 || this.queue.length > 0) await new Promise((resolve) => setTimeout(resolve, 1))
  }

  private pump() {
    while (this.running < this.maxRunning && this.queue.length > 0) {
      const job = this.queue.shift()!
      this.running++
      this.run(job).finally(() => {
        this.running--
        this.pump()
      })
    }
  }

  private async run(job: Job) {
    const started = this.now()
    job.status = 'running'
    try {
      const all: Trade[] = []
      for (const wallet of job.wallets) {
        try {
          all.push(...(await fetchWalletYear(this.coingecko, wallet, RECAP_YEAR, this.now(), job)))
        } catch (error) {
          if (error instanceof BotCapError) job.botWallet = wallet
          throw error
        }
      }
      job.rows = all.length
      // Too few transactions can never pass the gate: stop before spending calls on tokens.
      const transactions = new Set(all.map((trade) => `${trade.wallet}|${trade.txHash}`)).size
      if (transactions < MIN_TRADES) {
        job.summary = { trades: transactions, activeDays: countDays(all, job.timeZone) }
        job.status = 'not_enough_data'
      } else {
        const addresses = [...new Set(all.flatMap((trade) => [trade.fromToken, trade.toToken]))]
        const [facts, kinds] = await Promise.all([this.tokens.facts(addresses, job), this.tokens.kinds(job)])
        const decisions = toDecisions(all, kindFinder(facts, kinds))
        job.summary = { trades: decisions.length, activeDays: countDays(decisions, job.timeZone) }
        job.decisions = decisions
        job.tokens = facts
        job.status = job.summary.trades < MIN_TRADES || job.summary.activeDays < MIN_ACTIVE_DAYS ? 'not_enough_data' : 'ready'
      }
    } catch (error) {
      job.status = error instanceof BotCapError ? 'bot' : 'failed'
      if (job.status === 'failed') this.log(`recap failed: ${error instanceof Error ? error.message : 'unknown error'}`)
    }
    if (job.status !== 'failed') this.stats.finished++
    if (job.status === 'bot') {
      this.stats.botCapHits++
      this.log(`bot cap hit: ${this.stats.botCapHits} of ${this.stats.finished} recaps so far`)
    }
    this.log(`recap ${job.status}: wallets=${job.wallets.length} calls=${job.calls} rows=${job.rows ?? 0} decisions=${job.decisions?.length ?? 0} plans=${job.decisions?.filter((decision) => decision.plan).length ?? 0} tokens=${job.tokens?.size ?? 0} ms=${this.now() - started}`)
  }

  private forgetOld() {
    const limit = this.now() - JOB_TTL_MS
    for (const [id, job] of this.jobs) {
      if (job.createdAt >= limit) continue
      this.jobs.delete(id)
      if (this.byKey.get(job.key) === id) this.byKey.delete(job.key)
    }
  }
}

// Days with at least one decision, counted in the phone's time zone.
function countDays(trades: { time: number }[], timeZone: string): number {
  const format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
  return new Set(trades.map((trade) => format.format(trade.time * 1000))).size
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
