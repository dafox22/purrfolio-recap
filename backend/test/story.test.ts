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
const images: Record<string, string> = {}
const base = (decisions: Decision[], timeZone = 'UTC', moods = {}) => ({
  year: 2026,
  decisions,
  timeZone,
  symbolOf,
  kindOf,
  moods,
  now: NOW,
  aliveOf: (token: string) => !dead.has(token),
  launchOf: (token: string) => launches[token] ?? null,
  imageOf: (token: string) => images[token] ?? null,
  nameOf: (token: string) => (token === 'jup' ? ' Jupiter ' : null),
})
const story = (decisions: Decision[], timeZone = 'UTC', moods = {}) => buildStory(base(decisions, timeZone, moods))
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
  images.jup = 'https://images.test/jup.png'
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
  // JUP has a logo on Coingecko, the others have none.
  assert.deepEqual(
    top.tokens.map(({ symbol, trades, image }) => ({ symbol, trades, image })),
    [
      { symbol: 'JUP', trades: 3, image: 'https://images.test/jup.png' },
      { symbol: 'WIF', trades: 2, image: null },
      { symbol: 'Bonk', trades: 1, image: null },
    ],
  )
  delete images.jup
  assert.equal(top.days.length, 365)
  assert.equal(top.days[5], 2)
  assert.equal(top.days[31], 1)
  // Every listed token carries its own days of the year: the app shows them on a tap.
  assert.deepEqual(top.tokens[0].days, top.days)
  for (const token of top.tokens) {
    assert.equal(token.days.length, 365)
    assert.equal(token.days.reduce((sum, count) => sum + count, 0), token.trades)
  }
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
  assert.deepEqual(story(decisions).hold, { symbol: 'JUP', days: 60, month: 0, endMonth: 2, from: 9, to: 69, held: false })
})

test('a token that was never sold is still held, unless it no longer trades', () => {
  const decisions = [amounts('buy', at(2, 1), [[WSOL, 1]], [['jup', 100]]), amounts('buy', at(0, 5), [[WSOL, 1]], [['rug', 100]])]
  symbols.rug = 'RUG'
  dead.add('rug')
  assert.deepEqual(story(decisions).hold, { symbol: 'JUP', days: 283, month: 2, endMonth: 11, from: 59, to: 342, held: true })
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
  assert.deepEqual(result.age, { year: 2024, tokens: 4, oldest: { symbol: 'Bonk', year: 2022, image: null }, youngest: { symbol: 'RUG', year: 2026, image: null } })
  assert.equal(story([buy('jup', 1), buy('wif', 2)]).age, null)
})

test('crypto age: a token is never younger than its first trade', () => {
  const year = (value: number, month = 5) => Date.UTC(value, month, 1) / 1000
  // The pools WIF trades in today were opened in 2027, long after the buy in January 2026.
  Object.assign(launches, { jup: year(2024), wif: year(2027), bonk: year(2022) })
  const buy = (token: string, day: number) => decision('buy', at(0, day), [[WSOL, 50]], [[token, 50]])
  const age = story([buy('jup', 1), buy('wif', 2), buy('bonk', 3)]).age!
  assert.deepEqual(age.youngest, { symbol: 'WIF', year: 2026, image: null })
  assert.equal(age.year, 2024)
})

test('still standing: the tokens bought this year that still trade', () => {
  const buy = (token: string, day: number) => decision('buy', at(0, day), [[WSOL, 50]], [[token, 50]])
  const decisions = [buy('jup', 1), buy('wif', 2), buy('bonk', 3), buy('rug', 4), buy('nameless', 5), buy('jup', 6), decision('sell', at(0, 7), [['old', 50]], [[WSOL, 50]])]
  dead.add('rug')
  dead.add('nameless')
  const standing = story(decisions).standing!
  assert.deepEqual([standing.picks, standing.alive], [5, 3])
  // One entry per dot: the ones that still trade first, in the order of the first buy. A token
  // without a ticker has no name to show.
  assert.deepEqual(standing.tokens.map((token) => [token.symbol, token.alive]), [['JUP', true], ['WIF', true], ['Bonk', true], ['RUG', false], [null, false]])
  assert.deepEqual(standing.tokens[0], { symbol: 'JUP', name: 'Jupiter', image: null, alive: true })
  assert.equal(story(decisions.slice(0, 4)).standing, null)
  dead.clear()
})

test('the card: tokens traded, the most traded token, the busiest month; no rule met is a Loaf', () => {
  const buy = (token: string, month: number, day: number) => decision('buy', at(month, day), [[WSOL, 50]], [[token, 50]])
  // A token that no longer trades has no open hold, so nothing here is a long hold.
  dead.add('jup')
  const card = story([buy('jup', 0, 1), buy('wif', 2, 2), buy('jup', 2, 3), buy('nameless', 2, 4), buy('jup', 5, 5)]).card!
  dead.clear()
  assert.equal(card.type, 'loaf')
  assert.deepEqual(card.why, {})
  assert.equal(card.tokens, 3)
  assert.equal(card.mostTraded, 'JUP')
  assert.equal(card.busiestMonth, 2)
  assert.equal(story([]).card, null)
})

test('Diamond Paw: a long hold of a living token the wallet kept working with', () => {
  const held = [amounts('buy', at(0, 5), [[WSOL, 1]], [['jup', 100]]), amounts('buy', at(3, 5), [[WSOL, 1]], [['jup', 50]])]
  const card = story(held).card!
  assert.equal(card.type, 'diamond')
  assert.deepEqual(card.why, { symbol: 'JUP', days: 338, held: true })
  // A forgotten bag (one buy, nothing since) is not a real hold.
  assert.equal(story(held.slice(0, 1)).card!.type, 'loaf')
  // Under 1,000 holders the token is still named when screen 4 already names it.
  const quiet = buildStory({ ...base(held), holdersOf: () => ({ today: 300, chart: [] }) }).card!
  assert.deepEqual(quiet.why, { symbol: 'JUP', days: 338, held: true })
  // Only one token traded, so there is no screen 3, and under 1,000 holders it is not named.
  assert.equal(quiet.mostTraded, null)
  // A longer forgotten bag of $WIF is screen 4; the Diamond hold is $JUP and is not named there.
  const bag = [amounts('buy', at(0, 2), [[WSOL, 1]], [['wif', 100]]), ...held]
  const other = buildStory({ ...base(bag), holdersOf: () => ({ today: 300, chart: [] }) })
  assert.equal(other.hold!.symbol, 'WIF')
  assert.equal(other.card!.type, 'diamond')
  assert.deepEqual(other.card!.why, { symbol: null, days: 338, held: true })
})

test('the card agrees with the story: the most traded token and the Diamond hold (metrics check, N8)', () => {
  const buy = (token: string, month: number, day: number) => decision('buy', at(month, day), [[WSOL, 50]], [[token, 50]])
  for (const token of ['jup', 'wif', 'bonk']) dead.add(token)
  // $JUP wins screen 3 with 200 holders, $WIF has 5,000.
  const trades = [buy('jup', 0, 1), buy('jup', 0, 2), buy('jup', 0, 3), buy('jup', 0, 4), buy('wif', 1, 1), buy('wif', 1, 2), buy('wif', 1, 3), buy('bonk', 2, 1)]
  const holders = (token: string) => ({ today: token === 'jup' ? 200 : 5000, chart: [] })
  const shown = buildStory({ ...base(trades), holdersOf: holders })
  assert.equal(shown.top!.tokens[0].symbol, 'JUP')
  assert.equal(shown.card!.mostTraded, 'JUP')
  // Without screen 3 (two tokens only) $JUP is not named, and $WIF does not take its place.
  const few = buildStory({ ...base(trades.slice(0, 7)), holdersOf: holders })
  assert.equal(few.top, null)
  assert.equal(few.card!.mostTraded, null)
  dead.clear()

  // A token without a ticker held 346 days with a buy on the way, and $JUP held 20 days.
  const holds = [
    amounts('buy', at(0, 1), [[WSOL, 1]], [['nameless', 100]]),
    amounts('buy', at(1, 1), [[WSOL, 1]], [['nameless', 50]]),
    amounts('buy', at(5, 1), [[WSOL, 1]], [['jup', 100]]),
    amounts('buy', at(5, 5), [[WSOL, 1]], [['jup', 50]]),
    amounts('sell', at(5, 21), [['jup', 150]], [[WSOL, 2]]),
  ]
  const result = story(holds)
  assert.equal(result.hold!.days, 20)
  // The nameless hold cannot make a Diamond Paw that screen 4 never showed.
  assert.notEqual(result.card!.type, 'diamond')
})

test('Night Shift Cat and Zoomies: late trades, and holds under two days', () => {
  const night = Array.from({ length: 6 }, (_, i) => decision('buy', at(0, 1 + i, i < 4 ? 23 : 12), [[WSOL, 50]], [['jup', 50]]))
  dead.add('jup')
  assert.equal(story(night).card!.type, 'night')
  // The same trades are afternoon trades on a phone in New York.
  assert.equal(story(night, 'America/New_York').card!.type, 'loaf')
  dead.clear()

  const flips = ['jup', 'wif', 'bonk', 'rug'].flatMap((token, i) => [amounts('buy', at(1, 1 + 3 * i, 12), [[WSOL, 1]], [[token, 100]]), amounts('sell', at(1, 1 + 3 * i, 18), [[token, 100]], [[WSOL, 1]])])
  assert.equal(story(flips).card!.type, 'zoomies')
  // Three holds are too few to call it.
  assert.equal(story(flips.slice(0, 6)).card!.type, 'loaf')
})

test('Survivor Picker and Scout come from the standing and early data; the strongest fit wins', () => {
  const tokens = ['jup', 'wif', 'bonk', 'rug', 't5', 't6', 't7', 't8']
  const picks = tokens.map((token, i) => decision('buy', at(4, 1 + i), [[WSOL, 50]], [[token, 50]]))
  dead.add('t8')
  const survivor = story(picks).card!
  assert.equal(survivor.type, 'survivor')
  assert.deepEqual(survivor.why, { alive: 7, picks: 8 })
  dead.clear()

  // The holders of every token grew 20 times since the buy: a score of 2 beats the survivors.
  const chart: [number, number][] = [[at(4, 1) - 86400, 500], [at(4, 20), 4000]]
  const scout = buildStory({ ...base(picks), holdersOf: () => ({ today: 10_000, chart }) }).card!
  assert.equal(scout.type, 'scout')
  assert.deepEqual(scout.why, { symbol: 'JUP', from: 500, to: 10_000 })
})

test('Narrative Hopper: three eras in one year', () => {
  const groups: Record<string, 'memes' | 'ai' | 'depin' | 'defi'> = { wif: 'memes', bonk: 'memes', rug: 'ai', t5: 'depin', jup: 'defi' }
  const run = (token: string, month: number) => Array.from({ length: 4 }, (_, i) => decision('buy', at(month, 1 + i), [[WSOL, 50]], [[token, 50]]))
  const decisions = [...run('wif', 0), ...run('bonk', 1), ...run('rug', 4), ...run('t5', 7), decision('buy', at(7, 20), [[WSOL, 50]], [['jup', 50]])]
  symbols.t5 = 'T5'
  // Without long holds in the way: none of these tokens still trades.
  for (const token of Object.keys(groups)) dead.add(token)
  const card = buildStory({ ...base(decisions), groupOf: (token) => groups[token] ?? 'other' }).card!
  dead.clear()
  assert.equal(card.type, 'hopper')
  assert.deepEqual(card.why.eras, [{ group: 'memes', quarter: 0 }, { group: 'ai', quarter: 1 }, { group: 'depin', quarter: 2 }])
})

// The first weekly readings of SKR: 228 holders the day before the airdrop, 30,757 a week later.
const SKR = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'
const skrChart: [number, number][] = [[at(0, 19, 0), 228], [at(0, 26, 0), 30_757]]
// A wallet that bought `token` on 21 January, and seven other tokens so the card has its picks.
const boughtInJanuary = (token: string) => [
  decision('buy', at(0, 21, 2, 34), [['usdc', 170]], [[token, 170]]),
  ...['jup', 'wif', 'bonk', 'rug', 't5', 't6', 't7'].map((other, i) => decision('buy', at(4, 1 + i), [[WSOL, 50]], [[other, 50]])),
]
const holdersOnly = (token: string, today: number, chart: [number, number][]) => (asked: string) => (asked === token ? { today, chart } : { today: null, chart: [] })

test('SKR never gets "You were early" or a Scout card: nearly every Seeker owner got it in the airdrop', () => {
  symbols[SKR] = 'SKR'
  const result = buildStory({ ...base(boughtInJanuary(SKR)), holdersOf: holdersOnly(SKR, 46_249, skrChart) })
  assert.equal(result.early, null)
  assert.notEqual(result.card!.type, 'scout')
  // It is the mint address that counts: another token with the same ticker and the same chart is early.
  symbols.copy = 'SKR'
  const copy = buildStory({ ...base(boughtInJanuary('copy')), holdersOf: holdersOnly('copy', 46_249, skrChart) })
  // 46,000 / 230 from the rounded numbers on the screen, not 202 from the exact counts.
  assert.deepEqual([copy.early!.kind, copy.early!.symbol, copy.early!.from, copy.early!.to, copy.early!.times], ['early', 'SKR', 230, 46_000, 200])
  assert.equal(copy.card!.type, 'scout')
})

test('situation A makes a Scout, situations B and C do not', () => {
  symbols.gem = 'GEM'
  // A: 500 holders at the buy, 10,000 today.
  const early = buildStory({ ...base(boughtInJanuary('gem')), holdersOf: holdersOnly('gem', 10_000, [[at(0, 19, 0), 500], [at(0, 26, 0), 4000]]) })
  assert.equal(early.early!.kind, 'early')
  assert.equal(early.card!.type, 'scout')
  assert.deepEqual(early.card!.why, { symbol: 'GEM', from: 500, to: 10_000 })
  // B: 6,000 holders at the buy, 90,000 today.
  const wave = buildStory({ ...base(boughtInJanuary('gem')), holdersOf: holdersOnly('gem', 90_000, [[at(0, 19, 0), 6000], [at(0, 26, 0), 40_000]]) })
  assert.deepEqual([wave.early!.kind, wave.early!.times], ['wave', 15])
  assert.notEqual(wave.card!.type, 'scout')
  // C: the wallet sold GEM on 2 January and first bought it on 21 January.
  const soldFirst = [decision('sell', at(0, 2), [['gem', 300]], [['usdc', 300]]), ...boughtInJanuary('gem')]
  const had = buildStory({ ...base(soldFirst), holdersOf: holdersOnly('gem', 10_000, [[at(0, 19, 0), 500], [at(0, 26, 0), 4000]]) })
  assert.equal(had.early!.kind, 'had')
  assert.notEqual(had.card!.type, 'scout')
})

test('situation D: a big coin from another chain gets no "You were early"', () => {
  symbols.hype = 'HYPE'
  const input = { ...base(boughtInJanuary('hype')), holdersOf: holdersOnly('hype', 87_520, [[at(0, 19, 0), 18_385], [at(0, 26, 0), 18_772]]) }
  // Without its group it would be on the wave (4 times more holders).
  assert.equal(buildStory({ ...input, groupOf: () => 'other' }).early!.kind, 'wave')
  assert.equal(buildStory({ ...input, groupOf: (token) => (token === 'hype' ? 'majors' : 'other') }).early, null)
})

test('crypto age: a big coin from another chain is not named as the oldest or the youngest', () => {
  const year = (value: number, month = 5) => Date.UTC(value, month, 1) / 1000
  symbols.weth = 'WETH'
  symbols.cbbtc = 'cbBTC'
  for (const token of Object.keys(launches)) delete launches[token]
  Object.assign(launches, { weth: year(2022), jup: year(2024), wif: year(2025), cbbtc: year(2026, 0) })
  const buy = (token: string, day: number) => decision('buy', at(1, day), [[WSOL, 50]], [[token, 50]])
  const decisions = [buy('weth', 1), buy('jup', 2), buy('wif', 3), buy('cbbtc', 4)]
  const groupOf = (token: string) => (token === 'weth' || token === 'cbbtc' ? ('majors' as const) : ('other' as const))
  const age = buildStory({ ...base(decisions), groupOf }).age!
  // The average still counts all four.
  assert.deepEqual([age.year, age.tokens], [2024, 4])
  assert.equal(age.oldest.symbol, 'JUP')
  assert.equal(age.youngest.symbol, 'WIF')
  // Without the groups, or when every dated token is a big coin, the dates decide as before.
  assert.equal(buildStory(base(decisions)).age!.oldest.symbol, 'WETH')
  assert.equal(buildStory({ ...base(decisions), groupOf: () => 'majors' }).age!.oldest.symbol, 'WETH')
  for (const token of Object.keys(launches)) delete launches[token]
})

test('a leg under a dollar inside a bigger decision is not a traded token', () => {
  const year = (value: number) => Date.UTC(value, 5, 1) / 1000
  symbols.ray = 'RAY'
  symbols.noprice = 'NOPRICE'
  for (const token of Object.keys(launches)) delete launches[token]
  Object.assign(launches, { ray: year(2021), noprice: year(2020), jup: year(2024), wif: year(2023), bonk: year(2022), rug: year(2025), t5: year(2025) })
  const buy = (token: string, day: number): Decision => ({ ...decision('buy', at(0, day), [[WSOL, 50]], [[token, 50]]), usd: 50 })
  // JUP sold for 9 dollars, and 0.40 dollars of RAY bought on the side.
  const side: Decision = { ...decision('swap', at(2, 1), [['jup', 9]], [[WSOL, 8.6], ['ray', 0.4]]), usd: 9 }
  // A leg Coingecko has no price for stays: nobody knows what it was worth.
  const unpriced: Decision = { ...decision('swap', at(2, 2), [['jup', 9]], [[WSOL, 9], ['noprice', 0]]), usd: 9 }
  const decisions = [buy('jup', 1), buy('wif', 2), buy('bonk', 3), buy('rug', 4), buy('t5', 5), side, unpriced]
  const result = buildStory({ ...base(decisions), groupOf: () => 'memes', holdersOf: () => ({ today: 10_000, chart: [[at(2, 1) - 86400, 100], [at(2, 8), 5000]] }) })
  const picks = result.standing!.tokens.map((token) => token.symbol)
  assert.equal(picks.includes('RAY'), false)
  assert.equal(picks.includes('NOPRICE'), true)
  assert.equal(result.standing!.picks, 6)
  // Without the side leg RAY (2021) is not the oldest token: NOPRICE (2020) and Bonk (2022) are there.
  assert.equal(result.age!.oldest.symbol, 'NOPRICE')
  assert.equal(result.age!.tokens, 6)
  // Not counted among the tokens traded, not in the DNA, and never "You were early".
  assert.equal(result.card!.tokens, 6)
  assert.equal(result.dna!.total, 8)
  assert.notEqual(result.early?.symbol, 'RAY')
  // In a decision under the dust limit nothing is left out (a plan of small fills, an anomalous row).
  const small: Decision = { ...decision('swap', at(2, 3), [['jup', 4]], [[WSOL, 3.6], ['ray', 0.4]]), usd: 4 }
  assert.equal(buildStory(base([...decisions, small])).standing!.tokens.some((token) => token.symbol === 'RAY'), true)
  for (const token of Object.keys(launches)) delete launches[token]
})

test('the clock of a time zone is the same with a kept formatter as with a new one', () => {
  const zones = ['UTC', 'Europe/Prague', 'America/New_York', 'Asia/Kolkata', 'Pacific/Apia', 'Australia/Lord_Howe']
  const start = Date.UTC(2026, 0, 1) / 1000
  for (let i = 0; i < 600; i++) {
    const seconds = start + i * 52_561
    const timeZone = zones[i % zones.length]
    const fresh = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(seconds * 1000).map((part) => [part.type, part.value]))
    const { year, month, day, hour, minute } = localTime(seconds, timeZone)
    assert.deepEqual([year, month + 1, day, hour, minute], [Number(fresh.year), Number(fresh.month), Number(fresh.day), Number(fresh.hour) % 24, Number(fresh.minute)])
  }
})
