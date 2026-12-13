// Alerts to Foxy's Telegram (Foxy, 13 Dec). Only with TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID set;
// without them nothing is sent. A message carries numbers only: never a wallet, an account or a
// key. Each kind is sent at most once an hour. Telegram failing, or the counts failing, never
// touches a recap: every error stops here.

import type { Store } from './store.ts'

// The levels (Claude's proposal, 13 Dec, waiting for Foxy's yes). The day and month levels are
// shares of the stops in recap-jobs.ts (125,000 a day, 470,000 a month).
export const ALERT_LEVELS = {
  dayPercent: [50, 80, 100],
  monthPercent: [70, 90],
  // Signed in wallets that used up their 1,000 calls of the day, in the last hour.
  ownersSpentPerHour: 3,
  // Accounts whose first recap ever was asked for in the last hour.
  newOwnersPerHour: 100,
  // 429 answers from Coingecko in 5 minutes, counted by one server instance.
  rateLimitedIn5Min: 20,
  // Recaps asked for in the last hour that failed: at least this many, and at least this share.
  failedPerHour: 10,
  failedShare: 0.1,
}

// What the database counts for the alerts (alert_counts in supabase/2026-12-alerts.sql).
export interface AlertCounts {
  dayCalls: number
  monthCalls: number
  ownersSpent: number
  newOwners: number
  created: number
  failed: number
}

const HOUR_MS = 60 * 60 * 1000
const RATE_WINDOW_MS = 5 * 60 * 1000
// The counts are asked for at most this often by one server instance.
const CHECK_EVERY_MS = 5 * 60 * 1000
const TELEGRAM_TIMEOUT_MS = 3_000

export interface AlertsOptions {
  token?: string
  chatId?: string
  // The shared cache: what was sent, so several server instances send a kind once an hour.
  cache: Store
  counts: () => Promise<AlertCounts>
  dayMaxCalls: number
  monthMaxCalls: number
  fetchFn?: typeof fetch
  now?: () => number
  log?: (line: string) => void
}

class TelegramStatus extends Error {
  status: number
  constructor(status: number) {
    super('telegram answered')
    this.status = status
  }
}

const number = (value: number) => Math.round(value).toLocaleString('en-US')
const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export class Alerts {
  private token: string
  private chatId: string
  private cache: Store
  private counts: () => Promise<AlertCounts>
  private dayMaxCalls: number
  private monthMaxCalls: number
  private fetchFn: typeof fetch
  private now: () => number
  private log: (line: string) => void
  private lastCheck = -Infinity
  private rateLimitedAt: number[] = []
  // When this instance last sent or saw sent each kind: a storm of 429s asks the cache once an hour.
  private sentHere = new Map<string, number>()

  constructor(options: AlertsOptions) {
    this.token = options.token ?? ''
    this.chatId = options.chatId ?? ''
    this.cache = options.cache
    this.counts = options.counts
    this.dayMaxCalls = options.dayMaxCalls
    this.monthMaxCalls = options.monthMaxCalls
    this.fetchFn = options.fetchFn ?? fetch
    this.now = options.now ?? Date.now
    this.log = options.log ?? ((line) => console.log(line))
  }

  get on(): boolean {
    return this.token !== '' && this.chatId !== ''
  }

  // Coingecko answered 429 (coingecko.ts). Counted in this instance only.
  rateLimited(): void {
    if (!this.on) return
    const now = this.now()
    this.rateLimitedAt = this.rateLimitedAt.filter((at) => at > now - RATE_WINDOW_MS)
    this.rateLimitedAt.push(now)
    const count = this.rateLimitedAt.length
    if (count >= ALERT_LEVELS.rateLimitedIn5Min) void this.send('coingecko-429', `${count} answers 429 from Coingecko in 5 minutes (one server instance).`)
  }

  // A recap had to wait for 00:00 UTC: the day's calls are used up. Once a day.
  async queueStarted(): Promise<void> {
    if (!this.on) return
    await this.sendOnce('queue', `queue:${utcDay(this.now())}`, 'The waiting line started: today\'s Coingecko calls are used up, new recaps wait for 00:00 UTC.')
  }

  // Asks the database for the counts, at most every 5 minutes, and sends what passed a level.
  async check(): Promise<void> {
    if (!this.on || this.now() - this.lastCheck < CHECK_EVERY_MS) return
    this.lastCheck = this.now()
    let counts: AlertCounts
    try {
      counts = await this.counts()
    } catch {
      this.log('alert counts were not read')
      return
    }
    await this.level('day', counts.dayCalls, this.dayMaxCalls, ALERT_LEVELS.dayPercent, utcDay(this.now()), 'today\'s')
    await this.level('month', counts.monthCalls, this.monthMaxCalls, ALERT_LEVELS.monthPercent, utcDay(this.now()).slice(0, 7), 'this month\'s')
    if (counts.ownersSpent >= ALERT_LEVELS.ownersSpentPerHour) {
      await this.send('owners-spent', `${number(counts.ownersSpent)} signed in wallets used up their 1,000 Coingecko calls of the day (active in the last hour).`)
    }
    if (counts.newOwners >= ALERT_LEVELS.newOwnersPerHour) {
      await this.send('new-owners', `${number(counts.newOwners)} new accounts asked for their first recap in the last hour.`)
    }
    if (counts.failed >= ALERT_LEVELS.failedPerHour && counts.failed >= ALERT_LEVELS.failedShare * counts.created) {
      await this.send('failed', `${number(counts.failed)} of ${number(counts.created)} recaps asked for in the last hour failed.`)
    }
  }

  // A use level (day or month): the highest level passed is sent once in its period; the lower
  // ones are then taken as sent too.
  private async level(kind: string, used: number, max: number, levels: number[], period: string, label: string) {
    const percent = (used / max) * 100
    const passed = levels.filter((level) => percent >= level)
    if (passed.length === 0) return
    const top = Math.max(...passed)
    try {
      const keys = passed.map((level) => `alert:${kind}-${level}:${period}`)
      const sent = await this.cache.getMany<boolean>(keys)
      if (sent.has(`alert:${kind}-${top}:${period}`)) return
      if (!(await this.send(kind, `${Math.floor(percent)} % of ${label} Coingecko calls used (${number(used)} of ${number(max)}).`))) return
      await this.cache.setMany(keys.map((key) => [key, true] as [string, boolean]), 32 * 24 * HOUR_MS)
    } catch {
      this.log('an alert was not sent')
    }
  }

  private async sendOnce(kind: string, mark: string, text: string) {
    try {
      const key = `alert:${mark}`
      if ((await this.cache.getMany<boolean>([key])).has(key)) return
      if (await this.send(kind, text)) await this.cache.setMany([[key, true]], 26 * HOUR_MS)
    } catch {
      this.log('an alert was not sent')
    }
  }

  // At most once an hour for each kind, over all server instances (two at the same moment may
  // both send: accepted). True when the message went out.
  private async send(kind: string, text: string): Promise<boolean> {
    if (!this.on || this.now() - (this.sentHere.get(kind) ?? -Infinity) < HOUR_MS) return false
    this.sentHere.set(kind, this.now())
    try {
      const key = `alert:${kind}`
      if ((await this.cache.getMany<boolean>([key])).has(key)) return false
      await this.cache.setMany([[key, true]], HOUR_MS)
      const response = await this.fetchFn(`https://api.telegram.org/bot${this.token}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: this.chatId, text: `Purrfolio Recap: ${text}` }),
        signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
      })
      // Only the status is logged, never the answer or the address: the address holds the token.
      if (!response.ok) throw new TelegramStatus(response.status)
      return true
    } catch (error) {
      this.log(error instanceof TelegramStatus ? `telegram alert not sent: ${error.status}` : 'telegram alert not sent')
      // Not sent: the kind may be tried again at the next check.
      this.sentHere.delete(kind)
      await this.cache.take(`alert:${kind}`).catch(() => {})
      return false
    }
  }
}
