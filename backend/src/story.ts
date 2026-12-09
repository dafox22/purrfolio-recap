// What the story screens show, computed once from the decisions of the year and stored with the
// job. The phone gets this and nothing else: no raw trades, no amounts, no addresses.
// Built so far: screen 1, the first trade of the year.

import type { Decision, Leg, TokenKind } from './decisions.ts'
import type { MoodDay, Moods } from './market.ts'
import { SOL_MINTS } from './tokens.ts'

// Raised whenever the story gains or changes a field, so a stored recap of an older shape is
// computed again instead of being shown with holes.
export const STORY_VERSION = 1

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
  // The Coingecko Fear & Greed index of that day (UTC). Null when Coingecko has no value for it.
  mood: MoodDay | null
}

export interface Story {
  version: number
  first: FirstTrade | null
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
    const utcDay = new Date(decision.time * 1000).toISOString().slice(0, 10)
    return {
      symbol,
      time: decision.time,
      month: local.month,
      day: local.day,
      weekday: local.weekday,
      hour: local.hour,
      minute: local.minute,
      mood: input.moods[utcDay] ?? null,
    }
  }
  return null
}

export function buildStory(input: StoryInput): Story {
  return { version: STORY_VERSION, first: firstTrade(input) }
}
