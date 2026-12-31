// What the story screens show, computed once from the decisions of the year and stored with the
// job. The phone gets this and nothing else: no raw trades, no amounts, no addresses.
// Built so far: screen 1 (the first trade of the year), screen 2 (days, busiest day, mood) and
// screen 3 (the most traded tokens), screen 4 (the longest hold), screen 5 (crypto age) and
// screen 8 (still standing), with screen 6 (the DNA, src/story-dna.ts) and screen 7 (you were
// early, src/story-early.ts) and screen 9 (the type and the year card).
// A screen that has too little behind it is left out by the rules of build notes section 12.

import type { DnaResult } from './dna.ts'
import { buildDna, type Dna, type DnaEra, type DnaTrade } from './story-dna.ts'
import { buildEarly, EARLY_GROWTH, NEVER_EARLY, type Early } from './story-early.ts'
import type { HolderPoint } from './token-info.ts'
import { DUST_USD, type Decision, type Leg, type TokenKind } from './decisions.ts'
import type { Mood, MoodDay, Moods } from './market.ts'
import { SOL_MINTS } from './tokens.ts'

// Raised whenever the story gains or changes a field, so a stored recap of an older shape is
// computed again instead of being shown with holes.
export const STORY_VERSION = 17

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
  // The logo of the token, when Coingecko has one.
  image: string | null
  // Trades of this token on each day of the year, 0 is 1 January. The app shows them when the
  // token is tapped in the list. They come from the trades the recap has anyway: no extra call.
  days: number[]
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
  // The first and the last day of the hold as days of the year on the phone's calendar, 0 is
  // 1 January. The app draws the year with these days filled.
  from: number
  to: number
  // True when the trades show no full sale: the token is still held.
  held: boolean
}

export interface AgeToken {
  symbol: string
  year: number
  image: string | null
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
  // One entry per pick, for its dot: the ones that still trade first, each part in the order of
  // the first buy. `symbol` is null for a token Coingecko has no ticker for.
  tokens: StandingToken[]
}

export interface StandingToken {
  symbol: string | null
  name: string | null
  image: string | null
  alive: boolean
}

const MAX_NAME_LENGTH = 40

// Screen 9: the type of the wallets, the title of the year card (build notes, section 15).
export type TypeName = 'diamond' | 'scout' | 'survivor' | 'hopper' | 'night' | 'zoomies' | 'loaf'

export interface Card {
  type: TypeName
  // What the line under the card says, by type. A token is named only when 1,000 or more wallets
  // hold it (the share card rule).
  why: {
    symbol?: string | null
    days?: number
    // Diamond Paw: is the token of that hold still held.
    held?: boolean
    from?: number
    to?: number
    alive?: number
    picks?: number
    eras?: DnaEra[]
  }
  // Different tokens traded this year, SOL and dollars left out.
  tokens: number
  mostTraded: string | null
  // The month with the most trades, 0 is January.
  busiestMonth: number
}

// The lines of the six type rules. A score is the wallet's value divided by its line.
const DIAMOND_DAYS = 180
const SURVIVOR_SHARE = 0.5
const SURVIVOR_MIN_PICKS = 8
const HOPPER_ERAS = 3
const NIGHT_SHARE = 0.5
const ZOOMIES_SHARE = 0.5
const ZOOMIES_MIN_HOLDS = 4
const SHORT_HOLD_SECONDS = 2 * 24 * 60 * 60
const SCORE_CAP = 2.5
const NAMEABLE_HOLDERS = 1000

export const MIN_HOLD_DAYS = 1
export const MIN_AGE_TOKENS = 3
export const MIN_PICKS = 5
// A position that shrank to this share of its peak counts as sold.
const SOLD_OUT_SHARE = 0.02

export interface Story {
  version: number
  // True when a part could not be loaded because Coingecko failed (an error after the retries,
  // not a token without data): the first prices, the categories and holders, or the market mood.
  // Such a story is made again the next time the recap is opened (recap-jobs.ts). A part left out
  // on purpose, at the recap's ceiling of calls, does not make a story partial. Absent otherwise.
  partial?: true
  // How many times a partial story was made again and stayed partial (or the new try failed).
  // At MAX_PARTIAL_TRIES the story is given as it is (recap-jobs.ts). Absent before the first try.
  partialTries?: number
  first: FirstTrade | null
  activity: Activity | null
  top: TopTokens | null
  hold: Hold | null
  age: Age | null
  dna: Dna | null
  early: Early | null
  standing: Standing | null
  card: Card | null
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
  // UNIX seconds: when the token was launched, as far as Coingecko knows (the first price of a
  // listed coin or the top pool of today, whichever is earlier).
  launchOf: (token: string) => number | null
  // The logo of a token on Coingecko's image servers.
  imageOf?: (token: string) => string | null
  // The full name of a token on Coingecko, like "Jupiter".
  nameOf?: (token: string) => string | null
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

// Making a formatter takes far longer than using one, and a big wallet asks for a hundred thousand
// moments: one per time zone is kept, or such a recap holds the whole process for seconds.
const FORMATS_MAX = 50
const formats = new Map<string, Intl.DateTimeFormat>()
function formatOf(timeZone: string): Intl.DateTimeFormat {
  const kept = formats.get(timeZone)
  if (kept) return kept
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
  if (formats.size >= FORMATS_MAX) formats.clear()
  formats.set(timeZone, format)
  return format
}

// A moment as the clock and the calendar show it in a time zone.
export function localTime(seconds: number, timeZone: string): LocalTime {
  const parts: Record<string, string> = {}
  for (const part of formatOf(timeZone).formatToParts(seconds * 1000)) parts[part.type] = part.value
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

// A leg worth under this much, inside a decision of DUST_USD or more, is a side effect of the
// route and not a trade of that token (metrics check, N7: 0.44 dollars of RAY next to a 9 dollar
// sale made RAY a pick and the oldest token of the year). A leg without a price (0 dollars)
// stays: nobody knows what it was worth.
const SMALL_LEG_USD = 1

// The legs of a decision that count as a traded token.
function tradedLegs(decision: Decision, side: 'any' | 'bought' = 'any'): Leg[] {
  const legs = side === 'bought' ? decision.bought : [...decision.sold, ...decision.bought]
  if (decision.usd < DUST_USD) return legs
  return legs.filter((leg) => !(leg.usd > 0 && leg.usd < SMALL_LEG_USD))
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

interface Ranked {
  token: string
  symbol: string
  image: string | null
  trades: number
  first: number
  days: number[]
}

// The tokens of the year by trades. A trade counts once for every token in it.
function rankTokens(input: StoryInput): Ranked[] {
  const length = Math.round((Date.UTC(input.year + 1, 0, 1) - Date.UTC(input.year, 0, 1)) / DAY_MS)
  const seen = new Map<string, Ranked>()
  for (const decision of input.decisions) {
    const index = dayIndex(decision.time, input.year, input.timeZone)
    if (index < 0) continue
    const tokens = new Set(tradedLegs(decision).map((leg) => leg.token))
    for (const token of tokens) {
      if (input.kindOf(token) !== 'token') continue
      // A token Coingecko has no ticker for cannot be named, so it is not ranked.
      const symbol = cleanSymbol(input.symbolOf(token))
      if (!symbol) continue
      let entry = seen.get(token)
      if (!entry) seen.set(token, (entry = { token, symbol, image: input.imageOf?.(token) ?? null, trades: 0, first: decision.time, days: new Array(length).fill(0) }))
      entry.trades++
      entry.days[index]++
    }
  }
  // Most trades first; with equal trades the token that was traded first.
  return [...seen.values()].sort((a, b) => b.trades - a.trades || a.first - b.first)
}

// Screen 3: which tokens the wallets traded most.
function topTokens(ranked: Ranked[]): TopTokens | null {
  if (ranked.length < MIN_TOP_TOKENS || ranked[0].trades < MIN_TOP_TRADES) return null
  return { tokens: ranked.slice(0, TOP_LIST).map(({ symbol, trades, image, days }) => ({ symbol, trades, image, days })), days: ranked[0].days }
}

interface Span {
  token: string
  start: number
  end: number
  // True when the trades show no full sale.
  held: boolean
  // How often the wallets bought more or sold a part while holding.
  moves: number
}

// Every stretch between a first buy and the sale of everything, per token over all connected
// wallets. Only what the trades of this year show: a buy before this year, a transfer or a sale
// under the dust limit is not seen.
function holdSpans(input: StoryInput): Span[] {
  const end = Math.min(input.now, Date.UTC(input.year + 1, 0, 1) / 1000)
  const open = new Map<string, { start: number; amount: number; peak: number; moves: number }>()
  const spans: Span[] = []
  for (const decision of input.decisions) {
    for (const leg of decision.bought) {
      if (input.kindOf(leg.token) !== 'token' || !(leg.amount > 0)) continue
      const position = open.get(leg.token)
      if (!position) open.set(leg.token, { start: decision.time, amount: leg.amount, peak: leg.amount, moves: 0 })
      else {
        position.amount += leg.amount
        position.peak = Math.max(position.peak, position.amount)
        position.moves++
      }
    }
    for (const leg of decision.sold) {
      const position = open.get(leg.token)
      if (!position) continue
      position.amount -= leg.amount
      if (position.amount <= position.peak * SOLD_OUT_SHARE) {
        spans.push({ token: leg.token, start: position.start, end: decision.time, held: false, moves: position.moves })
        open.delete(leg.token)
      } else position.moves++
    }
  }
  // Still held. A token that no longer trades is left out: nobody can tell when that hold ended.
  for (const [token, position] of open) if (input.aliveOf(token)) spans.push({ token, start: position.start, end, held: true, moves: position.moves })
  return spans
}

const longest = (spans: Span[]): Span | null => spans.reduce<Span | null>((best, span) => (!best || span.end - span.start > best.end - best.start ? span : best), null)
const daysOf = (span: Span) => Math.floor((span.end - span.start) / (DAY_MS / 1000))

// The spans of tokens that have a ticker: only those can be named on screen 4 and on the card.
const named = (input: StoryInput, spans: Span[]) => spans.filter((span) => cleanSymbol(input.symbolOf(span.token)))

// The hold screen 4 shows, or null when it is skipped.
function shownHold(input: StoryInput, spans: Span[]): Span | null {
  const found = longest(named(input, spans))
  return found && daysOf(found) >= MIN_HOLD_DAYS ? found : null
}

// Screen 4: the longest hold of a token that has a ticker.
function longestHold(input: StoryInput, spans: Span[]): Hold | null {
  const found = shownHold(input, spans)
  if (!found) return null
  const yearEnd = Date.UTC(input.year + 1, 0, 1) / 1000
  const lastDay = Math.round((Date.UTC(input.year + 1, 0, 1) - Date.UTC(input.year, 0, 1)) / DAY_MS) - 1
  // On the phone's calendar the first trades of the year can still be the old year, and the
  // last second of the year can already be the new one.
  const from = dayIndex(found.start, input.year, input.timeZone)
  const to = dayIndex(Math.min(found.end, yearEnd - 1), input.year, input.timeZone)
  return {
    symbol: cleanSymbol(input.symbolOf(found.token))!,
    days: daysOf(found),
    month: localTime(found.start, input.timeZone).month,
    // The last second of the year is still December.
    endMonth: localTime(Math.min(found.end, yearEnd - 1), input.timeZone).month,
    from: from < 0 ? 0 : from,
    to: to < 0 ? lastDay : to,
    held: found.held,
  }
}

// The tokens of this year: everything but SOL, liquid staking tokens and stablecoins, and but
// a token that was only a small side leg (tradedLegs).
function tradedTokens(input: StoryInput, side: 'any' | 'bought'): string[] {
  const tokens = new Set<string>()
  for (const decision of input.decisions) {
    if (localTime(decision.time, input.timeZone).year !== input.year) continue
    for (const leg of tradedLegs(decision, side)) if (input.kindOf(leg.token) === 'token') tokens.add(leg.token)
  }
  return [...tokens]
}

// Screen 5: the launch years of the traded tokens. A token without a launch date or a ticker is
// left out.
function age(input: StoryInput): Age | null {
  // The first trade of every token. A token cannot be younger than that, even when all the pools
  // it trades in today were opened later.
  const firstTrade = new Map<string, number>()
  for (const decision of input.decisions) {
    for (const leg of [...decision.sold, ...decision.bought]) firstTrade.set(leg.token, Math.min(firstTrade.get(leg.token) ?? Infinity, decision.time))
  }
  const dated: { symbol: string; image: string | null; launch: number; year: number; major: boolean }[] = []
  for (const token of tradedTokens(input, 'any')) {
    const pool = input.launchOf(token)
    const symbol = cleanSymbol(input.symbolOf(token))
    if (pool === null || !symbol) continue
    const launch = Math.min(pool, firstTrade.get(token) ?? pool)
    dated.push({ symbol, image: input.imageOf?.(token) ?? null, launch, year: new Date(launch * 1000).getUTCFullYear(), major: input.groupOf?.(token) === 'majors' })
  }
  if (dated.length < MIN_AGE_TOKENS) return null
  dated.sort((a, b) => a.launch - b.launch)
  // A big coin from another chain is not named as the oldest or the youngest: its date is the
  // first price of the wrapped coin (WETH: 2022), not the age of the coin itself. When every
  // dated token is one of them there is nobody else to name.
  const named = dated.some((token) => !token.major) ? dated.filter((token) => !token.major) : dated
  const oldest = named[0]
  const youngest = named[named.length - 1]
  return {
    year: Math.round(dated.reduce((sum, token) => sum + token.year, 0) / dated.length),
    tokens: dated.length,
    oldest: { symbol: oldest.symbol, year: oldest.year, image: oldest.image },
    youngest: { symbol: youngest.symbol, year: youngest.year, image: youngest.image },
  }
}

// Screen 8: the picks are the tokens bought this year. A token Coingecko does not know is gone.
function standing(input: StoryInput): Standing | null {
  const picks = tradedTokens(input, 'bought')
  if (picks.length < MIN_PICKS) return null
  const tokens = picks.map((token): StandingToken => {
    const name = (input.nameOf?.(token) ?? '').trim().slice(0, MAX_NAME_LENGTH).trim()
    return { symbol: cleanSymbol(input.symbolOf(token)), name: name.length > 0 ? name : null, image: input.imageOf?.(token) ?? null, alive: input.aliveOf(token) }
  })
  // The sort is stable: inside each part the order of the first buy stays.
  tokens.sort((a, b) => Number(b.alive) - Number(a.alive))
  return { picks: picks.length, alive: tokens.filter((token) => token.alive).length, tokens }
}

// Screen 6: every trade of a token this year, with the token's group.
function dna(input: StoryInput): Dna | null {
  const groupOf = input.groupOf
  if (!groupOf) return null
  const trades: DnaTrade[] = []
  for (const decision of input.decisions) {
    const local = localTime(decision.time, input.timeZone)
    if (local.year !== input.year) continue
    const tokens = new Set(tradedLegs(decision).map((leg) => leg.token))
    for (const token of tokens) if (input.kindOf(token) === 'token') trades.push({ token, month: local.month, group: groupOf(token) })
  }
  return buildDna(trades, (token) => ({ symbol: cleanSymbol(input.symbolOf(token)), image: input.imageOf?.(token) ?? null }))
}

// The tokens bought this year with the moment of the first buy. Only tokens that have a ticker
// and still trade: the others never get "You were early". Neither does a token on the
// NEVER_EARLY list (SKR), so its holders are not asked for either.
export function firstBuys(input: Pick<StoryInput, 'decisions' | 'year' | 'timeZone' | 'kindOf' | 'symbolOf' | 'aliveOf'>): Map<string, number> {
  const buys = new Map<string, number>()
  for (const decision of input.decisions) {
    if (localTime(decision.time, input.timeZone).year !== input.year) continue
    for (const leg of tradedLegs(decision, 'bought')) {
      if (buys.has(leg.token) || input.kindOf(leg.token) !== 'token' || NEVER_EARLY.has(leg.token)) continue
      if (!cleanSymbol(input.symbolOf(leg.token)) || !input.aliveOf(leg.token)) continue
      buys.set(leg.token, decision.time)
    }
  }
  return buys
}

function early(input: StoryInput): Early | null {
  const holdersOf = input.holdersOf
  if (!holdersOf) return null
  // The first sale of every token: a token sold before it was first bought came from somewhere
  // else (an airdrop, a transfer, a buy before this year), so the wallets did not find it.
  const firstSale = new Map<string, number>()
  for (const decision of input.decisions) {
    for (const leg of decision.sold) if (!firstSale.has(leg.token)) firstSale.set(leg.token, decision.time)
  }
  const candidates = [...firstBuys(input)]
    // A big coin from another chain (HYPE over Wormhole, WETH, cbBTC): the holders are those of
    // the wrapped coin on Solana, and nobody was early on the coin itself. No screen for it.
    .filter(([token]) => input.groupOf?.(token) !== 'majors')
    .map(([token, boughtAt]) => {
      const holders = holdersOf(token)
      return {
        symbol: cleanSymbol(input.symbolOf(token))!,
        boughtAt,
        month: localTime(boughtAt, input.timeZone).month,
        holdersToday: holders.today,
        chart: holders.chart,
        hadBefore: (firstSale.get(token) ?? Infinity) < boughtAt,
      }
    })
  return buildEarly(candidates, input.now)
}

// Screen 9: the strongest fit of the six rules wins, Loaf catches everyone else.
function card(input: StoryInput, parts: { ranked: Ranked[]; spans: Span[]; dna: Dna | null; early: Early | null; standing: Standing | null }): Card | null {
  const months: number[] = new Array(12).fill(0)
  let trades = 0
  let night = 0
  for (const decision of input.decisions) {
    const local = localTime(decision.time, input.timeZone)
    if (local.year !== input.year) continue
    trades++
    months[local.month]++
    if (local.hour >= 22 || local.hour < 4) night++
  }
  if (trades === 0) return null

  // A token is named only when enough wallets hold it. Without holder numbers every ticker passes.
  // The card never hides a token the story already named on its own screen, and never names
  // another one in its place (metrics check, N8: screen 3 said $AAA and the card "Most traded:
  // $BBB", screen 4 named the token and the card said "one token").
  const nameable = (token: string) => !input.holdersOf || (input.holdersOf(token).today ?? 0) >= NAMEABLE_HOLDERS
  const shownTop = topTokens(parts.ranked) ? parts.ranked[0].token : null
  const shownHoldToken = shownHold(input, parts.spans)?.token ?? null

  // 1 Diamond Paw: a real hold. No wrapped majors, the token still trades, and the wallets did
  // something with it on the way, so a forgotten bag does not count. Only tokens with a ticker,
  // like screen 4: so the Diamond hold is never longer than the hold screen 4 and the card's
  // "Longest hold" show (N8: "held one token for 346 days" next to "Longest hold: 20 days").
  const real = longest(named(input, parts.spans).filter((span) => input.aliveOf(span.token) && span.moves > 0 && input.groupOf?.(span.token) !== 'majors'))
  // 6 Zoomies: a hold that is still open and younger than two days says nothing yet.
  const judged = parts.spans.filter((span) => !span.held || span.end - span.start >= SHORT_HOLD_SECONDS)
  const short = judged.filter((span) => span.end - span.start < SHORT_HOLD_SECONDS).length
  const eras = parts.dna?.eras ?? []
  const standing = parts.standing

  const scores: [TypeName, number][] = [
    ['diamond', real ? daysOf(real) / DIAMOND_DAYS : 0],
    // Only a buy that was really early (story-early.ts, EarlyKind) makes a Scout.
    ['scout', parts.early?.kind === 'early' ? parts.early.times / EARLY_GROWTH : 0],
    ['survivor', standing && standing.picks >= SURVIVOR_MIN_PICKS ? standing.alive / standing.picks / SURVIVOR_SHARE : 0],
    ['hopper', eras.length / HOPPER_ERAS],
    ['night', night / trades / NIGHT_SHARE],
    ['zoomies', judged.length >= ZOOMIES_MIN_HOLDS ? short / judged.length / ZOOMIES_SHARE : 0],
  ]
  let type: TypeName = 'loaf'
  let best = 0
  // A tie goes to the rule that comes first.
  for (const [name, score] of scores) {
    const capped = Math.min(SCORE_CAP, score)
    if (capped >= 1 && capped > best) {
      type = name
      best = capped
    }
  }

  const why: Card['why'] = {}
  if (type === 'diamond' && real) {
    why.symbol = nameable(real.token) || real.token === shownHoldToken ? cleanSymbol(input.symbolOf(real.token)) : null
    why.days = daysOf(real)
    why.held = real.held
  } else if (type === 'scout' && parts.early) {
    why.symbol = parts.early.symbol
    why.from = parts.early.from
    why.to = parts.early.to
  } else if (type === 'survivor' && standing) {
    why.alive = standing.alive
    why.picks = standing.picks
  } else if (type === 'hopper') {
    why.eras = eras.slice(0, 3)
  }

  let busiestMonth = 0
  for (let month = 1; month < 12; month++) if (months[month] > months[busiestMonth]) busiestMonth = month
  return {
    type,
    why,
    tokens: tradedTokens(input, 'any').length,
    // The winner of screen 3, or nothing: never a token further down the list.
    mostTraded: parts.ranked[0] && (parts.ranked[0].token === shownTop || nameable(parts.ranked[0].token)) ? parts.ranked[0].symbol : null,
    busiestMonth,
  }
}

export function buildStory(input: StoryInput): Story {
  const ranked = rankTokens(input)
  const spans = holdSpans(input)
  const parts = { ranked, spans, dna: dna(input), early: early(input), standing: standing(input) }
  return {
    version: STORY_VERSION,
    first: firstTrade(input),
    activity: activity(input),
    top: topTokens(ranked),
    hold: longestHold(input, spans),
    age: age(input),
    dna: parts.dna,
    early: parts.early,
    standing: parts.standing,
    card: card(input, parts),
  }
}
