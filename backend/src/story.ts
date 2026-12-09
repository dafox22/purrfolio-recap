// What the story screens show, computed once from the decisions of the year and stored with the
// job. The phone gets this and nothing else: no raw trades, no amounts, no addresses.
// Built so far: screen 1 (the first trade of the year) and screen 2 (days, busiest day, mood).

import type { Decision, Leg, TokenKind } from './decisions.ts'
import type { Mood, MoodDay, Moods } from './market.ts'
import { SOL_MINTS } from './tokens.ts'

// Raised whenever the story gains or changes a field, so a stored recap of an older shape is
// computed again instead of being shown with holes.
export const STORY_VERSION = 2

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
  // Trades in each hour of that day on the phone's clock, 24 numbers.
  hours: number[]
  // The hour with the most trades (the earlier one when two are equal) and its trades.
  topHour: number
  topHourTrades: number
  mood: Mood | null
}

export interface Activity {
  // Days of the year with at least one trade, and all trades of the year.
  activeDays: number
  trades: number
  // Trades on each day of the year on the phone's calendar, 0 is 1 January.
  days: number[]
  busiest: BusiestDay
  // On how many active days the market was in each mood, from extreme fear to extreme greed.
  // Null when Coingecko had no index for any of the active days.
  moodDays: number[] | null
}

export interface Story {
  version: number
  first: FirstTrade | null
  activity: Activity | null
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

  return {
    activeDays: days.filter((count) => count > 0).length,
    trades,
    days,
    busiest: {
      month: date.getUTCMonth(),
      day: date.getUTCDate(),
      index: top,
      trades: days[top],
      hours,
      topHour,
      topHourTrades: hours[topHour],
      mood: input.moods[dayKey(input.year, date.getUTCMonth(), date.getUTCDate())]?.mood ?? null,
    },
    moodDays: known > 0 ? moodDays : null,
  }
}

export function buildStory(input: StoryInput): Story {
  return { version: STORY_VERSION, first: firstTrade(input), activity: activity(input) }
}
