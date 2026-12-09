import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Coingecko } from '../src/coingecko.ts'
import { Market, toSolYear } from '../src/market.ts'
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
