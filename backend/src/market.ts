// The $SOL line of the year for the intro: one point per month, from Coingecko daily prices.
// The same for every user, so it is fetched once and kept for 12 hours in the shared cache.

import type { Coingecko } from './coingecko.ts'
import { getOne, type Store } from './store.ts'

const KEEP_MS = 12 * 60 * 60 * 1000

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

export class Market {
  private coingecko: Coingecko
  private store: Store
  private now: () => number
  private pending = new Map<number, Promise<SolYear | null>>()

  constructor(options: { coingecko: Coingecko; store: Store; now?: () => number }) {
    this.coingecko = options.coingecko
    this.store = options.store
    this.now = options.now ?? Date.now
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
    const body = await this.coingecko.get(`/coins/solana/market_chart/range?vs_currency=usd&from=${from}&to=${to}`)
    const value = toSolYear(year, body?.prices ?? [])
    if (value) await this.store.setMany([[`sol:${year}`, value]], KEEP_MS)
    return value
  }
}
