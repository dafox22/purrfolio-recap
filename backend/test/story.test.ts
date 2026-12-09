import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Decision, DecisionType, TokenKind } from '../src/decisions.ts'
import { buildStory, cleanSymbol, leadToken, localTime, STORY_VERSION } from '../src/story.ts'

const WSOL = 'So11111111111111111111111111111111111111112'
const kinds: Record<string, TokenKind> = { [WSOL]: 'sol', jito: 'sol', usdc: 'stable' }
const kindOf = (token: string): TokenKind => kinds[token] ?? 'token'
const symbols: Record<string, string> = { jup: 'JUP', wif: '$WIF', usdc: 'USDC', jito: 'JitoSOL' }
const symbolOf = (token: string) => symbols[token] ?? null

function decision(type: DecisionType, time: number, sold: [string, number][], bought: [string, number][]): Decision {
  const legs = (items: [string, number][]) => items.map(([token, usd]) => ({ token, amount: 1, usd }))
  return { wallet: 'me', time, type, sold: legs(sold), bought: legs(bought), usd: 0, plan: false, fills: 1, anomalous: false }
}

const at = (month: number, day: number, hour = 12, minute = 0) => Date.UTC(2026, month, day, hour, minute) / 1000
const dead = new Set<string>()
const launches: Record<string, number> = {}
const NOW = Date.UTC(2026, 11, 9, 12) / 1000
const story = (decisions: Decision[], timeZone = 'UTC', moods = {}) =>
  buildStory({ year: 2026, decisions, timeZone, symbolOf, kindOf, moods, now: NOW, aliveOf: (token) => !dead.has(token), launchOf: (token) => launches[token] ?? null })
// A trade with token amounts, for the holds.
const amounts = (type: DecisionType, time: number, sold: [string, number][], bought: [string, number][]): Decision => {
  const legs = (items: [string, number][]) => items.map(([token, amount]) => ({ token, amount, usd: 50 }))
  return { wallet: 'me', time, type, sold: legs(sold), bought: legs(bought), usd: 50, plan: false, fills: 1, anomalous: false }
}

test('the clock and the calendar follow the time zone', () => {
  // 3 January 2026 was a Saturday.
  assert.deepEqual(localTime(at(0, 3, 14, 20), 'UTC'), { year: 2026, month: 0, day: 3, weekday: 6, hour: 14, minute: 20 })
  assert.deepEqual(localTime(at(0, 3, 23, 30), 'Europe/Prague'), { year: 2026, month: 0, day: 4, weekday: 0, hour: 0, minute: 30 })
  assert.deepEqual(localTime(at(6, 1, 2, 5), 'America/New_York'), { year: 2026, month: 5, day: 30, weekday: 2, hour: 22, minute: 5 })
})

test('the token of a trade: what was bought, for a sell what was sold, for SOL against dollars the SOL side', () => {
  assert.equal(leadToken(decision('buy', 0, [[WSOL, 100]], [['jup', 100]]), kindOf), 'jup')
  assert.equal(leadToken(decision('sell', 0, [['jup', 100]], [['usdc', 100]]), kindOf), 'jup')
  assert.equal(leadToken(decision('swap', 0, [['jup', 100]], [['wif', 100]]), kindOf), 'wif')
  assert.equal(leadToken(decision('base', 0, [[WSOL, 100]], [['usdc', 100]]), kindOf), WSOL)
  assert.equal(leadToken(decision('base', 0, [['usdc', 100]], [['jito', 100]]), kindOf), 'jito')
  // Two tokens bought in one go: the bigger one.
  assert.equal(leadToken(decision('buy', 0, [[WSOL, 100]], [['wif', 30], ['jup', 70]]), kindOf), 'jup')
})

test('tickers lose a "$" of their own', () => {
  assert.equal(cleanSymbol('$WIF'), 'WIF')
  assert.equal(cleanSymbol(' JUP '), 'JUP')
  assert.equal(cleanSymbol('$'), null)
  assert.equal(cleanSymbol(null), null)
})

test('the first trade of the year with its day, time and market mood', () => {
  const moods = { '2026-01-03': { value: 64, mood: 'greed' as const } }
  const result = story([decision('buy', at(0, 3, 14, 20), [[WSOL, 50]], [['jup', 50]]), decision('sell', at(1, 1), [['jup', 60]], [[WSOL, 60]])], 'UTC', moods)
  assert.equal(result.version, STORY_VERSION)
  assert.deepEqual(result.first, { symbol: 'JUP', time: at(0, 3, 14, 20), month: 0, day: 3, weekday: 6, hour: 14, minute: 20, mood: { value: 64, mood: 'greed' } })
})

test('the day, the clock and the mood all follow the phone calendar', () => {
  const moods = { '2026-01-03': { value: 20, mood: 'extreme_fear' as const }, '2026-01-04': { value: 80, mood: 'extreme_greed' as const } }
  const first = story([decision('buy', at(0, 3, 23, 30), [[WSOL, 50]], [['wif', 50]])], 'Europe/Prague', moods).first!
  assert.equal(first.symbol, 'WIF')
  assert.equal(first.day, 4)
  assert.equal(first.weekday, 0)
  assert.deepEqual(first.mood, { value: 80, mood: 'extreme_greed' })
})

test('wrapped SOL is $SOL, a day without an index has no mood', () => {
  const first = story([decision('base', at(2, 9), [['usdc', 50]], [[WSOL, 50]])]).first!
  assert.equal(first.symbol, 'SOL')
  assert.equal(first.mood, null)
})

test('a token without a ticker is passed over, and so is a trade that is still last year on the phone', () => {
  const decisions = [
    // 1 January 02:00 UTC is still 31 December in New York.
    decision('buy', at(0, 1, 2), [[WSOL, 50]], [['wif', 50]]),
    decision('buy', at(0, 2), [[WSOL, 50]], [['nameless', 50]]),
    decision('buy', at(0, 5), [[WSOL, 50]], [['jup', 50]]),
  ]
  assert.equal(story(decisions, 'America/New_York').first!.symbol, 'JUP')
  assert.equal(story(decisions, 'UTC').first!.symbol, 'WIF')
  assert.equal(story([decisions[1]]).first, null)
})

test('the days of the year, the busiest day by the hour and the mood of the active days', () => {
  const buy = (time: number) => decision('buy', time, [[WSOL, 50]], [['jup', 50]])
  const decisions = [
    buy(at(0, 1, 9)),
    buy(at(2, 11, 9)),
    buy(at(2, 11, 14, 5)),
    buy(at(2, 11, 14, 40)),
    buy(at(2, 11, 20)),
    buy(at(2, 12, 8)),
    // Three on 5 June too: the earlier day stays the busiest only when it has more.
    buy(at(5, 5, 1)),
    buy(at(5, 5, 2)),
    buy(at(5, 5, 3)),
  ]
  const moods = {
    '2026-01-01': { value: 20, mood: 'extreme_fear' as const },
    '2026-03-11': { value: 40, mood: 'fear' as const },
    '2026-03-12': { value: 40, mood: 'fear' as const },
  }
  const activity = story(decisions, 'UTC', moods).activity!
  assert.equal(activity.activeDays, 4)
  assert.equal(activity.trades, 9)
  assert.equal(activity.days.length, 365)
  assert.equal(activity.days[0], 1)
  // 11 March is day 31 + 28 + 10.
  assert.equal(activity.days[69], 4)
  assert.equal(activity.busiest.index, 69)
  assert.deepEqual(activity.busiest, { month: 2, day: 11, index: 69, trades: 4 })
  assert.deepEqual([activity.hourly!.topHour, activity.hourly!.topHourTrades], [14, 2])
  assert.equal(activity.hourly!.hours[9], 1)
  assert.equal(activity.hourly!.mood, 'fear')
  // Under 10 active days there is no mood part.
  assert.equal(activity.moodDays, null)
})

test('the mood of the active days needs 10 of them; days without an index are not counted', () => {
  const buy = (time: number) => decision('buy', time, [[WSOL, 50]], [['jup', 50]])
  const decisions = Array.from({ length: 11 }, (_, i) => buy(at(0, 1 + i)))
  const moods: Record<string, { value: number; mood: 'extreme_fear' | 'fear' | 'greed' }> = {}
  for (let day = 1; day <= 10; day++) moods[`2026-01-${String(day).padStart(2, '0')}`] = day <= 6 ? { value: 60, mood: 'greed' } : day <= 9 ? { value: 40, mood: 'fear' } : { value: 10, mood: 'extreme_fear' }
  const activity = story(decisions, 'UTC', moods).activity!
  assert.equal(activity.activeDays, 11)
  assert.deepEqual(activity.moodDays, [1, 3, 0, 6, 0])
  // One trade on the busiest day: no hours.
  assert.equal(activity.hourly, null)
  assert.equal(story(decisions.slice(0, 9), 'UTC', moods).activity!.moodDays, null)
})

test('no index at all gives no mood days, and days follow the phone calendar', () => {
  const buy = (time: number) => decision('buy', time, [[WSOL, 50]], [['jup', 50]])
  const activity = story([buy(at(0, 3, 23, 30)), buy(at(0, 4, 1))], 'Europe/Prague').activity!
  assert.equal(activity.moodDays, null)
  assert.equal(activity.activeDays, 1)
  assert.equal(activity.days[3], 2)
  assert.deepEqual(activity.busiest, { month: 0, day: 4, index: 3, trades: 2 })
  assert.equal(story([]).activity, null)
})

test('the most traded tokens: SOL and dollars are not ranked, a swap counts for both tokens', () => {
  const decisions = [
    decision('buy', at(0, 5), [[WSOL, 50]], [['wif', 50]]),
    decision('buy', at(0, 6), [['usdc', 50]], [['jup', 50]]),
    decision('sell', at(0, 6, 15), [['jup', 50]], [[WSOL, 50]]),
    decision('swap', at(1, 1), [['wif', 50]], [['jup', 50]]),
    decision('buy', at(1, 2), [[WSOL, 50]], [['bonk', 50]]),
    decision('base', at(1, 3), [[WSOL, 50]], [['usdc', 50]]),
    decision('buy', at(1, 4), [[WSOL, 50]], [['nameless', 50]]),
    decision('buy', at(1, 5), [[WSOL, 50]], [['jito', 50]]),
  ]
  symbols.bonk = 'Bonk'
  const top = story(decisions).top!
  assert.deepEqual(top.tokens, [{ symbol: 'JUP', trades: 3 }, { symbol: 'WIF', trades: 2 }, { symbol: 'Bonk', trades: 1 }])
  assert.equal(top.days.length, 365)
  assert.equal(top.days[5], 2)
  assert.equal(top.days[31], 1)
  // Two different tokens, or a winner with two trades: no screen.
  assert.equal(story(decisions.slice(0, 4)).top, null)
  assert.equal(story([decisions[0], decisions[1], decisions[4]]).top, null)
})

test('the longest hold: from the first buy to the sale of everything', () => {
  const decisions = [
    amounts('buy', at(0, 10), [[WSOL, 1]], [['jup', 100]]),
    amounts('buy', at(1, 1), [[WSOL, 1]], [['wif', 100]]),
    // Half of it sold: the hold goes on.
    amounts('sell', at(1, 10), [['jup', 50]], [[WSOL, 1]]),
    amounts('sell', at(1, 21), [['wif', 100]], [[WSOL, 1]]),
    amounts('sell', at(2, 11), [['jup', 49.5]], [[WSOL, 1]]),
    // A sale without a buy this year says nothing.
    amounts('sell', at(3, 1), [['bonk', 10]], [[WSOL, 1]]),
  ]
  assert.deepEqual(story(decisions).hold, { symbol: 'JUP', days: 60, month: 0, endMonth: 2, held: false })
})

test('a token that was never sold is still held, unless it no longer trades', () => {
  const decisions = [amounts('buy', at(2, 1), [[WSOL, 1]], [['jup', 100]]), amounts('buy', at(0, 5), [[WSOL, 1]], [['rug', 100]])]
  symbols.rug = 'RUG'
  dead.add('rug')
  assert.deepEqual(story(decisions).hold, { symbol: 'JUP', days: 283, month: 2, endMonth: 11, held: true })
  dead.delete('rug')
  assert.equal(story(decisions).hold?.symbol, 'RUG')
  // Under one day, a token without a ticker, SOL: no hold.
  assert.equal(story([amounts('buy', at(0, 5, 10), [[WSOL, 1]], [['jup', 100]]), amounts('sell', at(0, 5, 20), [['jup', 100]], [[WSOL, 1]])]).hold, null)
  assert.equal(story([amounts('buy', at(0, 5), [[WSOL, 1]], [['nameless', 100]])]).hold, null)
  assert.equal(story([amounts('base', at(0, 5), [['usdc', 100]], [[WSOL, 1]])]).hold, null)
})

test('crypto age: the average launch year with the oldest and the youngest token', () => {
  const year = (value: number, month = 5) => Date.UTC(value, month, 1) / 1000
  Object.assign(launches, { jup: year(2024), wif: year(2023), bonk: year(2022), rug: year(2026), [WSOL]: year(2020), nameless: year(2021) })
  const buy = (token: string, day: number) => decision('buy', at(0, day), [[WSOL, 50]], [[token, 50]])
  const result = story([buy('jup', 1), buy('wif', 2), buy('bonk', 3), buy('rug', 4), buy('nameless', 5), buy('unknown', 6)])
  // SOL, a token without a ticker and one without a launch date are left out.
  assert.deepEqual(result.age, { year: 2024, tokens: 4, oldest: { symbol: 'Bonk', year: 2022 }, youngest: { symbol: 'RUG', year: 2026 } })
  assert.equal(story([buy('jup', 1), buy('wif', 2)]).age, null)
})

test('still standing: the tokens bought this year that still trade', () => {
  const buy = (token: string, day: number) => decision('buy', at(0, day), [[WSOL, 50]], [[token, 50]])
  const decisions = [buy('jup', 1), buy('wif', 2), buy('bonk', 3), buy('rug', 4), buy('nameless', 5), buy('jup', 6), decision('sell', at(0, 7), [['old', 50]], [[WSOL, 50]])]
  dead.add('rug')
  dead.add('nameless')
  assert.deepEqual(story(decisions).standing, { picks: 5, alive: 3 })
  assert.equal(story(decisions.slice(0, 4)).standing, null)
  dead.clear()
})
