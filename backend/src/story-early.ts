// Story screen 7, "You were early" (build notes section 12, "Screen 5 is optional"): a token the
// wallets bought this year whose holders grew three times or more since that buy.
// What the screen says depends on how early the buy really was (Foxy, 14 Dec, after the metrics
// check): see EarlyKind.

import type { HolderPoint } from './token-info.ts'

// - early: the holders grew ten times or more and fewer than 5,000 wallets held the token at the
//   buy. "you got in early on". Only this one makes the Scout type.
// - wave: grew three times or more, but 5,000 or more wallets held it at the buy, or it grew
//   under ten times. "you were there as it grew".
// - had: the wallets sold the token this year before they first bought it, so they had it from
//   somewhere else (an airdrop, a transfer, last year). "you already had", with no growth number.
export type EarlyKind = 'early' | 'wave' | 'had'

export interface Early {
  kind: EarlyKind
  symbol: string
  // Month of the first buy on the phone's calendar.
  month: number
  // How many times more holders there are today, rounded down, from the two rounded numbers the
  // screen shows (UI check L8, 14 Dec): 1,300 to 230,000 says 176x, not the 171x of the exact counts.
  times: number
  // Holders at the reading closest to the buy and today, rounded: the chart has one point a week.
  from: number
  to: number
  // The holders line from shortly before the buy until today, at most 40 points.
  line: number[]
  // UNIX seconds of every point of the line, so a finger on the chart can read a date.
  dates: number[]
  // Where in the time of that line the wallets joined, 0 is its first point and 1 its last. It is
  // the weekly reading `from` comes from, so the dot sits on the number the screen names.
  you: number
}

export const MIN_HOLDERS_AT_BUY = 50
export const MIN_HOLDERS_TODAY = 1000
export const MIN_GROWTH = 3
// From this growth on, and under this many holders at the buy, the buy was really early.
export const EARLY_GROWTH = 10
export const EARLY_MAX_HOLDERS = 5000
// Tokens that never get "You were early", by mint address (a ticker can be copied).
// SKR, the Seeker token (Coingecko coin id "seeker"): nearly every Seeker owner got it in the
// airdrop of 20 January 2026, about 100,000 wallets, so "early" is never true for it. Its first
// weekly reading says 228 holders, from the day before the airdrop: a wallet that bought in the
// first days was told "you found $SKR at 230 holders". With SKR out, its Scout card is gone too.
export const NEVER_EARLY: ReadonlySet<string> = new Set(['SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'])
// The chart point for the buy may be at most this far from it.
const MAX_GAP_SECONDS = 8 * 24 * 60 * 60
// "The holder count did not fall after the buy": today it is not far under its highest point.
const MIN_SHARE_OF_PEAK = 0.7
const MAX_LINE_POINTS = 40

export interface EarlyCandidate {
  symbol: string
  // UNIX seconds of the first buy this year, and its month on the phone's calendar.
  boughtAt: number
  month: number
  holdersToday: number | null
  chart: HolderPoint[]
  // True when the wallets sold the token this year before they first bought it.
  hadBefore?: boolean
}

// The better kind goes first when several tokens qualify.
const KIND_ORDER: EarlyKind[] = ['early', 'wave', 'had']

// Two digits that count: 3,142 becomes 3,100 and 41,280 becomes 41,000.
export function roundHolders(count: number): number {
  if (count < 100) return Math.round(count)
  const unit = 10 ** (Math.floor(Math.log10(count)) - 1)
  return Math.round(count / unit) * unit
}

// The growth the screen names, from the rounded numbers it shows next to it. The kind of the buy
// is still decided on the exact counts.
export function shownTimes(from: number, to: number): number {
  return from > 0 ? Math.floor(to / from) : 0
}

export function buildEarly(candidates: EarlyCandidate[], now: number): Early | null {
  let best: { candidate: EarlyCandidate; atBuy: number; today: number; growth: number; index: number; kind: EarlyKind } | null = null
  for (const candidate of candidates) {
    const today = candidate.holdersToday
    if (today === null || today < MIN_HOLDERS_TODAY || candidate.chart.length < 2) continue
    // The weekly reading closest to the buy, before it or after it: always a number Coingecko
    // reported, and not always the lower one. Equally far: the earlier one.
    let index = 0
    for (let i = 1; i < candidate.chart.length; i++) {
      if (Math.abs(candidate.chart[i][0] - candidate.boughtAt) < Math.abs(candidate.chart[index][0] - candidate.boughtAt)) index = i
    }
    const [at, atBuy] = candidate.chart[index]
    if (Math.abs(at - candidate.boughtAt) > MAX_GAP_SECONDS) continue
    if (atBuy < MIN_HOLDERS_AT_BUY) continue
    const growth = today / atBuy
    if (growth < MIN_GROWTH) continue
    const peak = Math.max(today, ...candidate.chart.slice(index).map((point) => point[1]))
    if (today < peak * MIN_SHARE_OF_PEAK) continue
    const kind: EarlyKind = candidate.hadBefore ? 'had' : growth >= EARLY_GROWTH && atBuy < EARLY_MAX_HOLDERS ? 'early' : 'wave'
    // The better kind wins, inside one kind the biggest growth.
    const better = !best || KIND_ORDER.indexOf(kind) < KIND_ORDER.indexOf(best.kind) || (kind === best.kind && growth > best.growth)
    if (better) best = { candidate, atBuy, today, growth, index, kind }
  }
  if (!best) return null

  // The line: a few points before the buy for the run up, then everything until today.
  const chart = best.candidate.chart
  const lead = Math.max(1, Math.round((chart.length - best.index) * 0.2))
  const start = Math.max(0, best.index - lead)
  const points: HolderPoint[] = [...chart.slice(start), [now, best.today]]
  const span = points[points.length - 1][0] - points[0][0]
  const step = Math.max(1, Math.ceil(points.length / MAX_LINE_POINTS))
  // The point of the buy always stays on the line.
  const joined = best.index - start
  const kept = points.filter((_, i) => i % step === 0 || i === points.length - 1 || i === joined)
  const from = roundHolders(best.atBuy)
  const to = roundHolders(best.today)
  return {
    kind: best.kind,
    symbol: best.candidate.symbol,
    month: best.candidate.month,
    times: shownTimes(from, to),
    from,
    to,
    line: kept.map((point) => point[1]),
    dates: kept.map((point) => point[0]),
    you: span > 0 ? (points[joined][0] - points[0][0]) / span : 0,
  }
}
