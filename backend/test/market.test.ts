import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Coingecko } from '../src/coingecko.ts'
import { Market, moodOf, toMoods, toSolYear } from '../src/market.ts'
import { MemoryStore } from '../src/store.ts'

const day = (month: number, date: number) => Date.UTC(2026, month, date)

test('one point per month, scaled between the lowest and the highest month', () => {
  const prices: [number, number][] = [
    [day(0, 1), 100],
    [day(0, 2), 200],
    [day(1, 1), 50],
    [day(2, 1), 250],
    [Date.UTC(2025, 11, 31), 999],
  ]
  assert.deepEqual(toSolYear(2026, prices), { year: 2026, points: [0.5, 0, 1], highMonth: 2, lowMonth: 1 })
})

test('too little data gives no line', () => {
  assert.equal(toSolYear(2026, []), null)
  assert.equal(toSolYear(2026, [[day(0, 1), 100]]), null)
})

test('the year is fetched once and then kept', async () => {
  let requests = 0
  const fetchFn = (async () => {
    requests++
    return Response.json({ prices: [[day(0, 1), 100], [day(1, 1), 50]] })
  }) as typeof fetch
  const market = new Market({ coingecko: new Coingecko({ apiKey: 'k', fetchFn }), store: new MemoryStore(() => day(1, 2)), now: () => day(1, 2) })
  const [first, second] = await Promise.all([market.solYear(2026), market.solYear(2026)])
  assert.deepEqual(first, second)
  await market.solYear(2026)
  assert.equal(requests, 1)
})

test('the market mood per day, only days of the year', () => {
  const rows = [
    [Date.UTC(2025, 11, 31), 40, 'fear'],
    [day(0, 3), 64, 'greed'],
    [day(0, 4), 18.4, 'extreme_fear'],
    // A day without its word gets it from Coingecko's ranges.
    [day(0, 5), 50],
    ['broken'],
  ]
  assert.deepEqual(toMoods(2026, rows), {
    '2026-01-03': { value: 64, mood: 'greed' },
    '2026-01-04': { value: 18, mood: 'extreme_fear' },
    '2026-01-05': { value: 50, mood: 'neutral' },
  })
  assert.deepEqual(toMoods(2026, undefined), {})
  assert.deepEqual([0, 30, 31, 45, 46, 55, 56, 70, 71, 100].map(moodOf), ['extreme_fear', 'extreme_fear', 'fear', 'fear', 'neutral', 'neutral', 'greed', 'greed', 'extreme_greed', 'extreme_greed'])
})

test('the moods are fetched once, with enough days to reach 1 January', async () => {
  const asked: string[] = []
  const fetchFn = (async (input: string | URL | Request) => {
    asked.push(new URL(String(input)).search)
    return Response.json({ fear_and_greed: [[day(0, 3), 64, 'greed']] })
  }) as typeof fetch
  const now = () => day(1, 2)
  const market = new Market({ coingecko: new Coingecko({ apiKey: 'k', fetchFn }), store: new MemoryStore(now), now })
  const counter = { calls: 0 }
  const [first, second] = await Promise.all([market.moods(2026, counter), market.moods(2026)])
  assert.deepEqual(first, { '2026-01-03': { value: 64, mood: 'greed' } })
  assert.deepEqual(second, first)
  await market.moods(2026, counter)
  // 32 days since 1 January, plus two to be safe.
  assert.deepEqual(asked, ['?days=34'])
  assert.equal(counter.calls, 1)
})
