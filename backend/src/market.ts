// Market data that is the same for every user, so it is fetched once and kept for 12 hours in the
// shared cache:
// - the $SOL line of the year for the intro: one point per month, from Coingecko daily prices
// - the Coingecko Fear & Greed index of every day of the year

import type { CallCounter, Coingecko } from './coingecko.ts'
import { getOne, type Store } from './store.ts'

const KEEP_MS = 12 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

export interface SolYear {
  year: number
  // Average price of each month so far, scaled so the lowest month is 0 and the highest is 1.
  // The app draws a line from these. No dollar amounts leave the server.
  points: number[]
  // Index into points (0 is January) of the highest and the lowest month.
  highMonth: number
  lowMonth: number
}

export function toSolYear(year: number, prices: [number, number][]): SolYear | null {
  const sums: { total: number; days: number }[] = []
  for (const [time, price] of prices) {
    const date = new Date(time)
    if (date.getUTCFullYear() !== year || !Number.isFinite(price)) continue
    const month = date.getUTCMonth()
    sums[month] ??= { total: 0, days: 0 }
    sums[month].total += price
    sums[month].days++
  }
  const averages: number[] = []
  for (let month = 0; month < sums.length; month++) {
    // A month with no data would leave a hole in the line: stop there.
    if (!sums[month]) break
    averages.push(sums[month].total / sums[month].days)
  }
  if (averages.length < 2) return null
  const high = Math.max(...averages)
  const low = Math.min(...averages)
  const span = high - low || 1
  return {
    year,
    points: averages.map((value) => Math.round(((value - low) / span) * 1000) / 1000),
    highMonth: averages.indexOf(high),
    lowMonth: averages.indexOf(low),
  }
}

export type Mood = 'extreme_fear' | 'fear' | 'neutral' | 'greed' | 'extreme_greed'

export interface MoodDay {
  // The index of that day, 0 to 100.
  value: number
  mood: Mood
}

// Day as "2026-01-03" (UTC, as Coingecko counts its days) to the index of that day.
export type Moods = Record<string, MoodDay>

const MOODS: Mood[] = ['extreme_fear', 'fear', 'neutral', 'greed', 'extreme_greed']

// Coingecko's own ranges, for a day that comes without its word.
export function moodOf(value: number): Mood {
  if (value <= 30) return 'extreme_fear'
  if (value <= 45) return 'fear'
  if (value <= 55) return 'neutral'
  if (value <= 70) return 'greed'
  return 'extreme_greed'
}

// Rows are [time in ms, index, word].
export function toMoods(year: number, rows: unknown): Moods {
  const moods: Moods = {}
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!Array.isArray(row)) continue
    const [time, value, word] = row
    if (typeof time !== 'number' || typeof value !== 'number' || !Number.isFinite(value)) continue
    const date = new Date(time)
    if (date.getUTCFullYear() !== year) continue
    const index = Math.max(0, Math.min(100, Math.round(value)))
    moods[date.toISOString().slice(0, 10)] = { value: index, mood: MOODS.includes(word) ? word : moodOf(index) }
  }
  return moods
}

export class Market {
  private coingecko: Coingecko
  private store: Store
  private now: () => number
  private pending = new Map<number, Promise<SolYear | null>>()
  private pendingMoods = new Map<number, Promise<Moods>>()
  private usage: ((calls: number) => Promise<unknown>) | undefined

  // `usage` is told the calls of the $SOL line, which belongs to no recap, so the day's count of
  // calls (and its stop) has them too. The calls of the market moods count for the recap that
  // loaded them.
  constructor(options: { coingecko: Coingecko; store: Store; now?: () => number; usage?: (calls: number) => Promise<unknown> }) {
    this.coingecko = options.coingecko
    this.store = options.store
    this.now = options.now ?? Date.now
    this.usage = options.usage
  }

  async solYear(year: number): Promise<SolYear | null> {
    const kept = await getOne<SolYear>(this.store, `sol:${year}`)
    if (kept) return kept
    // Many phones may ask at once: they all wait for the same single call.
    let pending = this.pending.get(year)
    if (!pending) {
      pending = this.load(year).finally(() => this.pending.delete(year))
      this.pending.set(year, pending)
    }
    return pending
  }

  private async load(year: number): Promise<SolYear | null> {
    const from = Date.UTC(year, 0, 1) / 1000
    const to = Math.min(Date.UTC(year + 1, 0, 1) / 1000, Math.floor(this.now() / 1000))
    const counter: CallCounter = { calls: 0 }
    let body: any
    try {
      body = await this.coingecko.get(`/coins/solana/market_chart/range?vs_currency=usd&from=${from}&to=${to}`, counter)
    } finally {
      // Retries count too. A count that cannot be saved does not stop the line.
      if (counter.calls > 0) await this.usage?.(counter.calls).catch(() => {})
    }
    const value = toSolYear(year, body?.prices ?? [])
    if (value) await this.store.setMany([[`sol:${year}`, value]], KEEP_MS)
    return value
  }

  // The Fear & Greed index of every day of the year so far.
  async moods(year: number, counter?: CallCounter): Promise<Moods> {
    const kept = await getOne<Moods>(this.store, `moods:${year}`)
    if (kept) return kept
    let pending = this.pendingMoods.get(year)
    if (!pending) {
      pending = this.loadMoods(year, counter).finally(() => this.pendingMoods.delete(year))
      this.pendingMoods.set(year, pending)
    }
    return pending
  }

  private async loadMoods(year: number, counter?: CallCounter): Promise<Moods> {
    // The chart counts days back from today: ask for enough to reach 1 January.
    const days = Math.ceil((this.now() - Date.UTC(year, 0, 1)) / DAY_MS) + 2
    const body = await this.coingecko.get(`/global/fear_and_greed_chart?days=${Math.max(2, days)}`, counter)
    const moods = toMoods(year, body?.fear_and_greed)
    if (Object.keys(moods).length > 0) await this.store.setMany([[`moods:${year}`, moods]], KEEP_MS)
    return moods
  }
}
