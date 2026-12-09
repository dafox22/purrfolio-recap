// What the story screens show, computed once from the decisions of the year and stored with the
// job. The phone gets this and nothing else: no raw trades, no amounts, no addresses.
// Built so far: screen 1 (the first trade of the year), screen 2 (days, busiest day, mood) and
// screen 3 (the most traded tokens), screen 4 (the longest hold), screen 5 (crypto age) and
// screen 8 (still standing), with screen 6 (the DNA, src/story-dna.ts) and screen 7 (you were
// early, src/story-early.ts).
// A screen that has too little behind it is left out by the rules of build notes section 12.

import type { DnaResult } from './dna.ts'
import { buildDna, type Dna, type DnaTrade } from './story-dna.ts'
import { buildEarly, type Early } from './story-early.ts'
import type { HolderPoint } from './token-info.ts'
import type { Decision, Leg, TokenKind } from './decisions.ts'
import type { Mood, MoodDay, Moods } from './market.ts'
import { SOL_MINTS } from './tokens.ts'

// Raised whenever the story gains or changes a field, so a stored recap of an older shape is
// computed again instead of being shown with holes.
export const STORY_VERSION = 5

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

// Screen 4: the token that was held the longest, as far as the trades of this year show it.
export interface Hold {
  symbol: string
  days: number
  // Month of the first buy and month of the last day, on the phone's calendar.
  month: number
  endMonth: number
  // True when the trades show no full sale: the token is still held.
  held: boolean
}

export interface AgeToken {
  symbol: string
  year: number
}

// Screen 5: how old the traded tokens are.
export interface Age {
  // The average launch year of the traded tokens, rounded.
  year: number
  tokens: number
  oldest: AgeToken
  youngest: AgeToken
}

// Screen 8: how many of the tokens bought this year still trade today.
export interface Standing {
  picks: number
  alive: number
}

export const MIN_HOLD_DAYS = 1
export const MIN_AGE_TOKENS = 3
export const MIN_PICKS = 5
// A position that shrank to this share of its peak counts as sold.
const SOLD_OUT_SHARE = 0.02

export interface Story {
  version: number
  first: FirstTrade | null
  activity: Activity | null
  top: TopTokens | null
  hold: Hold | null
  age: Age | null
  dna: Dna | null
  early: Early | null
  standing: Standing | null
}

export interface StoryInput {
  year: number
  // Sorted by time, oldest first.
  decisions: Decision[]
  timeZone: string
  symbolOf: (token: string) => string | null
  kindOf: (token: string) => TokenKind
  moods: Moods
  // UNIX seconds: the moment the recap is made.
  now: number
  // True when the token still trades today.
  aliveOf: (token: string) => boolean
  // UNIX seconds: when the token was launched, as far as Coingecko knows.
  launchOf: (token: string) => number | null
  // The DNA group of a token. Without it the story has no DNA.
  groupOf?: (token: string) => DnaResult
  // Holders of a token today and over time. Without it the story has no "You were early".
  holdersOf?: (token: string) => { today: number | null; chart: HolderPoint[] }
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

// Screen 4: the longest stretch between a first buy and the sale of everything, per token over all
// connected wallets. Only what the trades of this year show: a buy before this year, a transfer
// or a sale under the dust limit is not seen.
function longestHold(input: StoryInput): Hold | null {
  const yearEnd = Date.UTC(input.year + 1, 0, 1) / 1000
  const end = Math.min(input.now, yearEnd)
  const open = new Map<string, { start: number; amount: number; peak: number }>()
  let best: { token: string; start: number; end: number; held: boolean } | null = null
  const consider = (token: string, start: number, until: number, held: boolean) => {
    if (!cleanSymbol(input.symbolOf(token))) return
    if (!best || until - start > best.end - best.start) best = { token, start, end: until, held }
  }
  for (const decision of input.decisions) {
    for (const leg of decision.bought) {
      if (input.kindOf(leg.token) !== 'token' || !(leg.amount > 0)) continue
      const position = open.get(leg.token)
      if (!position) open.set(leg.token, { start: decision.time, amount: leg.amount, peak: leg.amount })
      else {
        position.amount += leg.amount
        position.peak = Math.max(position.peak, position.amount)
      }
    }
    for (const leg of decision.sold) {
      const position = open.get(leg.token)
      if (!position) continue
      position.amount -= leg.amount
      if (position.amount <= position.peak * SOLD_OUT_SHARE) {
        consider(leg.token, position.start, decision.time, false)
        open.delete(leg.token)
      }
    }
  }
  // Still held. A token that no longer trades is left out: nobody can tell when that hold ended.
  for (const [token, position] of open) if (input.aliveOf(token)) consider(token, position.start, end, true)

  const found = best as { token: string; start: number; end: number; held: boolean } | null
  if (!found) return null
  const days = Math.floor((found.end - found.start) / (DAY_MS / 1000))
  if (days < MIN_HOLD_DAYS) return null
  return {
    symbol: cleanSymbol(input.symbolOf(found.token))!,
    days,
    month: localTime(found.start, input.timeZone).month,
    // The last second of the year is still December.
    endMonth: localTime(Math.min(found.end, yearEnd - 1), input.timeZone).month,
    held: found.held,
  }
}

// The tokens of this year: everything but SOL, liquid staking tokens and stablecoins.
function tradedTokens(input: StoryInput, side: 'any' | 'bought'): string[] {
  const tokens = new Set<string>()
  for (const decision of input.decisions) {
    if (localTime(decision.time, input.timeZone).year !== input.year) continue
    const legs = side === 'bought' ? decision.bought : [...decision.sold, ...decision.bought]
    for (const leg of legs) if (input.kindOf(leg.token) === 'token') tokens.add(leg.token)
  }
  return [...tokens]
}

// Screen 5: the launch years of the traded tokens. A token without a launch date or a ticker is
// left out.
function age(input: StoryInput): Age | null {
  const dated: { symbol: string; launch: number; year: number }[] = []
  for (const token of tradedTokens(input, 'any')) {
    const launch = input.launchOf(token)
    const symbol = cleanSymbol(input.symbolOf(token))
    if (launch === null || !symbol) continue
    dated.push({ symbol, launch, year: new Date(launch * 1000).getUTCFullYear() })
  }
  if (dated.length < MIN_AGE_TOKENS) return null
  dated.sort((a, b) => a.launch - b.launch)
  const oldest = dated[0]
  const youngest = dated[dated.length - 1]
  return {
    year: Math.round(dated.reduce((sum, token) => sum + token.year, 0) / dated.length),
    tokens: dated.length,
    oldest: { symbol: oldest.symbol, year: oldest.year },
    youngest: { symbol: youngest.symbol, year: youngest.year },
  }
}

// Screen 8: the picks are the tokens bought this year. A token Coingecko does not know is gone.
function standing(input: StoryInput): Standing | null {
  const picks = tradedTokens(input, 'bought')
  if (picks.length < MIN_PICKS) return null
  return { picks: picks.length, alive: picks.filter((token) => input.aliveOf(token)).length }
}

// Screen 6: every trade of a token this year, with the token's group.
function dna(input: StoryInput): Dna | null {
  const groupOf = input.groupOf
  if (!groupOf) return null
  const trades: DnaTrade[] = []
  for (const decision of input.decisions) {
    const local = localTime(decision.time, input.timeZone)
    if (local.year !== input.year) continue
    const tokens = new Set([...decision.sold, ...decision.bought].map((leg) => leg.token))
    for (const token of tokens) if (input.kindOf(token) === 'token') trades.push({ token, month: local.month, group: groupOf(token) })
  }
  return buildDna(trades)
}

// The tokens bought this year with the moment of the first buy. Only tokens that have a ticker
// and still trade: the others never get "You were early".
export function firstBuys(input: Pick<StoryInput, 'decisions' | 'year' | 'timeZone' | 'kindOf' | 'symbolOf' | 'aliveOf'>): Map<string, number> {
  const buys = new Map<string, number>()
  for (const decision of input.decisions) {
    if (localTime(decision.time, input.timeZone).year !== input.year) continue
    for (const leg of decision.bought) {
      if (buys.has(leg.token) || input.kindOf(leg.token) !== 'token') continue
      if (!cleanSymbol(input.symbolOf(leg.token)) || !input.aliveOf(leg.token)) continue
      buys.set(leg.token, decision.time)
    }
  }
  return buys
}

function early(input: StoryInput): Early | null {
  const holdersOf = input.holdersOf
  if (!holdersOf) return null
  const candidates = [...firstBuys(input)].map(([token, boughtAt]) => {
    const holders = holdersOf(token)
    return { symbol: cleanSymbol(input.symbolOf(token))!, boughtAt, month: localTime(boughtAt, input.timeZone).month, holdersToday: holders.today, chart: holders.chart }
  })
  return buildEarly(candidates, input.now)
}

export function buildStory(input: StoryInput): Story {
  return {
    version: STORY_VERSION,
    first: firstTrade(input),
    activity: activity(input),
    top: topTokens(input),
    hold: longestHold(input),
    age: age(input),
    dna: dna(input),
    early: early(input),
    standing: standing(input),
  }
}
