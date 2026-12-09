// What the story screens show, computed once from the decisions of the year and stored with the
// job. The phone gets this and nothing else: no raw trades, no amounts, no addresses.
// Built so far: screen 1 (the first trade of the year), screen 2 (days, busiest day, mood) and
// screen 3 (the most traded tokens).
// A screen that has too little behind it is left out by the rules of build notes section 12.

import type { Decision, Leg, TokenKind } from './decisions.ts'
import type { Mood, MoodDay, Moods } from './market.ts'
import { SOL_MINTS } from './tokens.ts'

// Raised whenever the story gains or changes a field, so a stored recap of an older shape is
// computed again instead of being shown with holes.
export const STORY_VERSION = 3

export interface FirstTrade {
  // The ticker without the "$". The app adds it.
  symbol: string
  // UNIX seconds.
  time: number
  // The same moment in the phone's time zone. month: 0 is January. weekday: 0 is Sunday.
  month: number
  day: number
  weekday: number
  hour: number
  minute: number
  // The Coingecko Fear & Greed index of that calendar day. Null when Coingecko has no value for it.
  mood: MoodDay | null
}

export interface BusiestDay {
  month: number
  day: number
  // Position in the year, 0 is 1 January.
  index: number
  trades: number
}

// The busiest day hour by hour.
export interface Hourly {
  // Trades in each hour of that day on the phone's clock, 24 numbers.
  hours: number[]
  // The hour with the most trades (the earlier one when two are equal) and its trades.
  topHour: number
  topHourTrades: number
  mood: Mood | null
}

// Screen 2 rules: the hours need a busiest day of 3 trades, the mood part 10 active days.
export const MIN_BUSIEST_TRADES = 3
export const MIN_MOOD_DAYS = 10
// Screen 3 rules: 3 different tokens, and 3 trades of the top token.
export const MIN_TOP_TOKENS = 3
export const MIN_TOP_TRADES = 3
export const TOP_LIST = 5

export interface Activity {
  // Days of the year with at least one trade, and all trades of the year.
  activeDays: number
  trades: number
  // Trades on each day of the year on the phone's calendar, 0 is 1 January.
  days: number[]
  busiest: BusiestDay
  // Null when the busiest day had under 3 trades.
  hourly: Hourly | null
  // On how many active days the market was in each mood, from extreme fear to extreme greed.
  // Null under 10 active days, or when Coingecko had no index for any of them.
  moodDays: number[] | null
}

export interface TopToken {
  symbol: string
  trades: number
}

export interface TopTokens {
  // The most traded tokens, the winner first, five at most. SOL, liquid staking tokens and
  // stablecoins are what people pay with, so they are not ranked.
  tokens: TopToken[]
  // Trades of the winner on each day of the year, 0 is 1 January.
  days: number[]
}

export interface Story {
  version: number
  first: FirstTrade | null
  activity: Activity | null
  top: TopTokens | null
}

export interface StoryInput {
  year: number
  // Sorted by time, oldest first.
  decisions: Decision[]
  timeZone: string
  symbolOf: (token: string) => string | null
  kindOf: (token: string) => TokenKind
  moods: Moods
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export interface LocalTime {
  year: number
  month: number
  day: number
  weekday: number
  hour: number
  minute: number
}

// A moment as the clock and the calendar show it in a time zone.
export function localTime(seconds: number, timeZone: string): LocalTime {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
    hour: 'numeric',
    minute: 'numeric',
  })
  const parts: Record<string, string> = {}
  for (const part of format.formatToParts(seconds * 1000)) parts[part.type] = part.value
  return {
    year: Number(parts.year),
    month: Number(parts.month) - 1,
    day: Number(parts.day),
    weekday: WEEKDAYS.indexOf(parts.weekday),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
  }
}

const two = (value: number) => String(value).padStart(2, '0')

// The key of a calendar day in the moods, like "2026-01-03".
function dayKey(year: number, month: number, day: number): string {
  return `${year}-${two(month + 1)}-${two(day)}`
}

const DAY_MS = 24 * 60 * 60 * 1000
export const MOOD_ORDER: Mood[] = ['extreme_fear', 'fear', 'neutral', 'greed', 'extreme_greed']

function biggest(legs: Leg[]): string | null {
  let best: Leg | null = null
  for (const leg of legs) if (!best || leg.usd > best.usd) best = leg
  return best?.token ?? null
}

// The token a decision is about: what was bought, or for a sell what was sold. Between SOL and a
// stablecoin it is the SOL side.
export function leadToken(decision: Decision, kindOf: (token: string) => TokenKind): string | null {
  if (decision.type === 'sell') return biggest(decision.sold)
  if (decision.type === 'base') {
    const sol = [...decision.bought, ...decision.sold].find((leg) => kindOf(leg.token) === 'sol')
    return sol?.token ?? biggest(decision.bought)
  }
  return biggest(decision.bought)
}

// Tickers are shown as "$JUP". Some tokens carry the "$" in their symbol already.
export function cleanSymbol(symbol: string | null | undefined): string | null {
  const clean = (symbol ?? '').trim().replace(/^\$+/, '').trim()
  return clean.length > 0 ? clean : null
}

function firstTrade(input: StoryInput): FirstTrade | null {
  for (const decision of input.decisions) {
    const local = localTime(decision.time, input.timeZone)
    // A trade in the first hours of 1 January (UTC) can still be last year on the phone's calendar.
    if (local.year !== input.year) continue
    const token = leadToken(decision, input.kindOf)
    if (!token) continue
    const symbol = SOL_MINTS.has(token) ? 'SOL' : cleanSymbol(input.symbolOf(token))
    // A token Coingecko has no ticker for cannot be named on the screen: take the next trade.
    if (!symbol) continue
    return {
      symbol,
      time: decision.time,
      month: local.month,
      day: local.day,
      weekday: local.weekday,
      hour: local.hour,
      minute: local.minute,
      mood: input.moods[dayKey(input.year, local.month, local.day)] ?? null,
    }
  }
  return null
}

// Screen 2: on which days of the year the wallets traded, the busiest of them hour by hour, and
// the market mood of the active days.
function activity(input: StoryInput): Activity | null {
  const yearStart = Date.UTC(input.year, 0, 1)
  const length = Math.round((Date.UTC(input.year + 1, 0, 1) - yearStart) / DAY_MS)
  const days: number[] = new Array(length).fill(0)
  const hoursOf = new Map<number, number[]>()
  let trades = 0
  for (const decision of input.decisions) {
    const local = localTime(decision.time, input.timeZone)
    if (local.year !== input.year) continue
    const index = Math.round((Date.UTC(input.year, local.month, local.day) - yearStart) / DAY_MS)
    days[index]++
    trades++
    let hours = hoursOf.get(index)
    if (!hours) hoursOf.set(index, (hours = new Array(24).fill(0)))
    hours[local.hour]++
  }
  if (trades === 0) return null

  // The busiest day: the earlier one when two are equal.
  let top = 0
  for (let index = 1; index < length; index++) if (days[index] > days[top]) top = index
  const date = new Date(yearStart + top * DAY_MS)
  const hours = hoursOf.get(top)!
  let topHour = 0
  for (let hour = 1; hour < 24; hour++) if (hours[hour] > hours[topHour]) topHour = hour

  const moodDays: number[] = [0, 0, 0, 0, 0]
  let known = 0
  for (let index = 0; index < length; index++) {
    if (days[index] === 0) continue
    const day = new Date(yearStart + index * DAY_MS)
    const mood = input.moods[dayKey(input.year, day.getUTCMonth(), day.getUTCDate())]
    if (!mood) continue
    moodDays[MOOD_ORDER.indexOf(mood.mood)]++
    known++
  }

  const activeDays = days.filter((count) => count > 0).length
  return {
    activeDays,
    trades,
    days,
    busiest: { month: date.getUTCMonth(), day: date.getUTCDate(), index: top, trades: days[top] },
    hourly:
      days[top] >= MIN_BUSIEST_TRADES
        ? { hours, topHour, topHourTrades: hours[topHour], mood: input.moods[dayKey(input.year, date.getUTCMonth(), date.getUTCDate())]?.mood ?? null }
        : null,
    moodDays: activeDays >= MIN_MOOD_DAYS && known > 0 ? moodDays : null,
  }
}

// Position of a moment in the year on the phone's calendar, or -1 when it is another year there.
function dayIndex(seconds: number, year: number, timeZone: string): number {
  const local = localTime(seconds, timeZone)
  if (local.year !== year) return -1
  return Math.round((Date.UTC(year, local.month, local.day) - Date.UTC(year, 0, 1)) / DAY_MS)
}

// Screen 3: which tokens the wallets traded most. A trade counts once for every token in it.
function topTokens(input: StoryInput): TopTokens | null {
  const length = Math.round((Date.UTC(input.year + 1, 0, 1) - Date.UTC(input.year, 0, 1)) / DAY_MS)
  const seen = new Map<string, { symbol: string; trades: number; first: number; days: number[] }>()
  for (const decision of input.decisions) {
    const index = dayIndex(decision.time, input.year, input.timeZone)
    if (index < 0) continue
    const tokens = new Set([...decision.sold, ...decision.bought].map((leg) => leg.token))
    for (const token of tokens) {
      if (input.kindOf(token) !== 'token') continue
      // A token Coingecko has no ticker for cannot be named, so it is not ranked.
      const symbol = cleanSymbol(input.symbolOf(token))
      if (!symbol) continue
      let entry = seen.get(token)
      if (!entry) seen.set(token, (entry = { symbol, trades: 0, first: decision.time, days: new Array(length).fill(0) }))
      entry.trades++
      entry.days[index]++
    }
  }
  // Most trades first; with equal trades the token that was traded first.
  const ranked = [...seen.values()].sort((a, b) => b.trades - a.trades || a.first - b.first)
  if (ranked.length < MIN_TOP_TOKENS || ranked[0].trades < MIN_TOP_TRADES) return null
  return { tokens: ranked.slice(0, TOP_LIST).map(({ symbol, trades }) => ({ symbol, trades })), days: ranked[0].days }
}

export function buildStory(input: StoryInput): Story {
  return { version: STORY_VERSION, first: firstTrade(input), activity: activity(input), top: topTokens(input) }
}
