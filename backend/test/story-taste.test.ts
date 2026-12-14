import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { DnaResult } from '../src/dna.ts'
import { buildDna, type DnaTrade } from '../src/story-dna.ts'
import { buildEarly, roundHolders, shownTimes, type EarlyCandidate } from '../src/story-early.ts'
import type { HolderPoint } from '../src/token-info.ts'

// `count` trades of one token in one month.
const trades = (token: string, group: DnaResult, month: number, count: number): DnaTrade[] => Array.from({ length: count }, () => ({ token, month, group }))

test('the DNA: the three biggest groups, the rest as other, month by month', () => {
  const dna = buildDna([
    ...trades('wif', 'memes', 0, 4),
    ...trades('bonk', 'memes', 1, 2),
    ...trades('jup', 'defi', 1, 3),
    ...trades('hnt', 'depin', 2, 2),
    ...trades('render', 'ai', 2, 1),
    ...trades('nameless', 'other', 2, 2),
    // SOL and dollars are not counted.
    ...trades('usdc', 'excluded', 2, 9),
  ])!
  assert.deepEqual(dna.groups, [
    { group: 'memes', trades: 6 },
    { group: 'defi', trades: 3 },
    { group: 'depin', trades: 2 },
  ])
  assert.equal(dna.total, 14)
  assert.equal(dna.other, 3)
  assert.equal(dna.mixed, false)
  assert.deepEqual(dna.months[0], [4, 0, 0, 0])
  assert.deepEqual(dna.months[1], [2, 3, 0, 0])
  assert.deepEqual(dna.months[2], [0, 0, 2, 3])
  assert.deepEqual(dna.months[11], [0, 0, 0, 0])
})

test('the DNA: every block names its three most traded tokens', () => {
  const name = (token: string) => ({ symbol: token === 'nameless' ? null : token.toUpperCase(), image: token === 'wif' ? 'https://images.test/wif.png' : null })
  const dna = buildDna(
    [
      ...trades('bonk', 'memes', 0, 2),
      ...trades('wif', 'memes', 0, 4),
      ...trades('popcat', 'memes', 0, 2),
      ...trades('pnut', 'memes', 0, 1),
      ...trades('jup', 'defi', 0, 3),
      ...trades('hnt', 'depin', 2, 2),
      // The other block: a small group and tokens without a group, one of them without a ticker.
      ...trades('render', 'ai', 2, 1),
      ...trades('nameless', 'other', 2, 2),
      ...trades('usdc', 'excluded', 2, 9),
    ],
    name,
  )!
  // Most trades first, with equal trades the token traded first. The fourth token is left out.
  assert.deepEqual(dna.tops[0][0], [
    { symbol: 'WIF', trades: 4, image: 'https://images.test/wif.png' },
    { symbol: 'BONK', trades: 2, image: null },
    { symbol: 'POPCAT', trades: 2, image: null },
  ])
  assert.deepEqual(dna.tops[0][1], [{ symbol: 'JUP', trades: 3, image: null }])
  assert.deepEqual(dna.tops[2][2], [{ symbol: 'HNT', trades: 2, image: null }])
  // A token without a ticker counts in the block but cannot be named.
  assert.equal(dna.months[2][3], 3)
  assert.deepEqual(dna.tops[2][3], [{ symbol: 'RENDER', trades: 1, image: null }])
  assert.deepEqual(dna.tops[11], [[], [], [], []])
})

test('no DNA under 5 tokens or when under 70% of the trades have a group', () => {
  assert.equal(buildDna([...trades('a', 'memes', 0, 9), ...trades('b', 'defi', 0, 9), ...trades('c', 'ai', 0, 9), ...trades('d', 'cats', 0, 9)]), null)
  const base = [...trades('a', 'memes', 0, 2), ...trades('b', 'defi', 0, 2), ...trades('c', 'ai', 0, 2), ...trades('d', 'cats', 0, 1)]
  assert.equal(buildDna([...base, ...trades('e', 'other', 0, 4)]), null)
  assert.notEqual(buildDna([...base, ...trades('e', 'other', 0, 3)]), null)
})

test('mixed: the biggest group has under 35% of the trades; equal groups follow the group order', () => {
  const dna = buildDna([...trades('a', 'defi', 0, 3), ...trades('b', 'memes', 0, 3), ...trades('c', 'ai', 0, 3), ...trades('d', 'cats', 0, 2), ...trades('e', 'rwa', 0, 1)])!
  assert.equal(dna.mixed, true)
  assert.deepEqual(dna.groups.map((share) => share.group), ['memes', 'ai', 'defi'])
  assert.equal(dna.other, 3)
})

test('eras: quarters in a row with the same leading group are one era', () => {
  const dna = buildDna([
    ...trades('wif', 'memes', 0, 5),
    ...trades('bonk', 'memes', 4, 4),
    ...trades('jup', 'defi', 4, 1),
    ...trades('render', 'ai', 7, 6),
    ...trades('hnt', 'depin', 7, 2),
    // Two trades in the last quarter: too few to lead it.
    ...trades('jup', 'defi', 10, 2),
  ])!
  assert.deepEqual(dna.eras, [
    { group: 'memes', quarter: 0 },
    { group: 'ai', quarter: 2 },
  ])
})

const week = (index: number) => Date.UTC(2026, 0, 5 + 7 * index) / 1000
const NOW = Date.UTC(2026, 11, 9) / 1000
const chartOf = (counts: number[]): HolderPoint[] => counts.map((count, index) => [week(index), count])
const candidate = (patch: Partial<EarlyCandidate>): EarlyCandidate => ({ symbol: 'BONK', boughtAt: week(2) + 3600, month: 0, holdersToday: 41_280, chart: chartOf([2000, 2600, 3142, 5000, 9000, 20_000, 38_000]), ...patch })

test('holders are rounded to two digits that count', () => {
  assert.equal(roundHolders(3142), 3100)
  assert.equal(roundHolders(41_280), 41_000)
  assert.equal(roundHolders(824_803), 820_000)
  assert.equal(roundHolders(87), 87)
})

test('you were early: holders at the week of the buy against today', () => {
  const early = buildEarly([candidate({})], NOW)!
  assert.equal(early.symbol, 'BONK')
  assert.equal(early.times, 13)
  assert.deepEqual([early.from, early.to], [3100, 41_000])
  // The line starts one point before the buy and ends today.
  assert.deepEqual(early.line, [2600, 3142, 5000, 9000, 20_000, 38_000, 41_280])
  // Every point of the line has its date, the last one is today.
  assert.deepEqual(early.dates, [week(1), week(2), week(3), week(4), week(5), week(6), NOW])
  // The dot sits on the weekly point the first number was read at.
  assert.equal(early.you, (week(2) - week(1)) / (NOW - week(1)))
  assert.equal(early.dates[1], week(2))
  assert.equal(roundHolders(early.line[1]), early.from)
})

test('you were early: the reading closest to the buy counts, before it or after it', () => {
  // Three days after the reading of week 2: that one is closer.
  const before = buildEarly([candidate({ boughtAt: week(2) + 3 * 86400 })], NOW)!
  assert.equal(before.from, 3100)
  assert.equal(before.times, 13)
  // Five days after it: the reading of week 3 is closer, so the growth is smaller.
  const after = buildEarly([candidate({ boughtAt: week(2) + 5 * 86400 })], NOW)!
  assert.equal(after.from, 5000)
  assert.equal(after.times, 8)
  assert.equal(after.you, (week(3) - week(2)) / (NOW - week(2)))
})

test('you were early: the rules that keep a token out, and the biggest growth wins', () => {
  // Under 1,000 holders today, under 50 at the buy, grew under three times, fell back, no chart near the buy.
  assert.equal(buildEarly([candidate({ holdersToday: 900 })], NOW), null)
  assert.equal(buildEarly([candidate({ chart: chartOf([10, 20, 40, 5000, 9000]) })], NOW), null)
  assert.equal(buildEarly([candidate({ holdersToday: 9000 })], NOW), null)
  assert.equal(buildEarly([candidate({ holdersToday: 20_000, chart: chartOf([2000, 2600, 3142, 5000, 60_000]) })], NOW), null)
  assert.equal(buildEarly([candidate({ boughtAt: week(0) - 30 * 86400 })], NOW), null)
  assert.equal(buildEarly([candidate({ holdersToday: null })], NOW), null)
  const winner = buildEarly([candidate({}), candidate({ symbol: 'WIF', chart: chartOf([900, 1000, 1100, 5000, 30_000]) })], NOW)!
  assert.equal(winner.symbol, 'WIF')
  assert.equal(winner.times, 37)
})

test('you were early, situation A: grew ten times or more from under 5,000 holders', () => {
  const early = buildEarly([candidate({})], NOW)!
  assert.equal(early.kind, 'early')
  assert.deepEqual([early.times, early.from], [13, 3100])
})

test('you were early, situation B: on the wave, under ten times or 5,000 holders and more at the buy', () => {
  // Grew 8 times: not ten.
  const slow = buildEarly([candidate({ boughtAt: week(2) + 5 * 86400 })], NOW)!
  assert.deepEqual([slow.kind, slow.times, slow.from], ['wave', 8, 5000])
  // Grew 15 times, but 6,000 wallets held it already.
  const crowded = buildEarly([candidate({ holdersToday: 90_000, chart: chartOf([4000, 5000, 6000, 20_000, 60_000, 85_000]) })], NOW)!
  assert.deepEqual([crowded.kind, crowded.times, crowded.from], ['wave', 15, 6000])
})

test('you were early, situation C: a token the wallets sold before they first bought it', () => {
  const early = buildEarly([candidate({ hadBefore: true })], NOW)!
  assert.equal(early.kind, 'had')
  assert.equal(early.to, 41_000)
})

test('you were early: the better situation wins before the bigger growth', () => {
  // WIF grew 37 times, but the wallets had it before. BONK grew 13 times and was bought early.
  const had = candidate({ symbol: 'WIF', hadBefore: true, chart: chartOf([900, 1000, 1100, 5000, 30_000]) })
  assert.equal(buildEarly([had, candidate({})], NOW)!.symbol, 'BONK')
  // A wave of 15 times loses to an early buy of 13 times.
  const wave = candidate({ symbol: 'JUP', holdersToday: 90_000, chart: chartOf([4000, 5000, 6000, 20_000, 60_000, 85_000]) })
  assert.equal(buildEarly([wave, candidate({})], NOW)!.symbol, 'BONK')
  // Without an early buy the wave goes before the token the wallets already had.
  assert.equal(buildEarly([had, wave], NOW)!.symbol, 'JUP')
})

test('the growth on the disc comes from the two rounded numbers next to it (UI check L8)', () => {
  // 1,312 holders at the buy and 225,000 today: the exact growth says 171x, the screen shows
  // "from 1,300 holders to 230,000", so the disc says 176x.
  assert.equal(roundHolders(1312), 1300)
  assert.equal(roundHolders(225_000), 230_000)
  assert.equal(shownTimes(1300, 230_000), 176)
  assert.equal(shownTimes(0, 5000), 0)
  for (const early of [buildEarly([candidate({})], NOW)!, buildEarly([candidate({ symbol: 'WIF', chart: chartOf([900, 1000, 1100, 5000, 30_000]) })], NOW)!]) {
    assert.equal(early.times, Math.floor(early.to / early.from))
  }
})
