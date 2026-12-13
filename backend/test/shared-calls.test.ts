// Recaps that run at the same time share Coingecko calls: one call for a token many recaps need,
// one call of 50 for the tokens of several recaps, and one load of the SOL and stablecoin lists.
// A shared call that fails fails for everyone who waits for it, and nothing is kept.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CallCapError, Coingecko, CoingeckoError } from '../src/coingecko.ts'
import { Market } from '../src/market.ts'
import { MemoryStore } from '../src/store.ts'
import { TokenInfos } from '../src/token-info.ts'
import { Tokens } from '../src/tokens.ts'

// A Coingecko that answers after a moment, so calls of different recaps really overlap.
function fakeCoingecko(options: { fail?: (path: string) => number | null } = {}) {
  const state = { paths: [] as string[] }
  const fetchFn = (async (input: string | URL | Request) => {
    const url = new URL(String(input))
    const path = url.pathname.replace('/api/v3', '') + url.search
    state.paths.push(path)
    await new Promise((resolve) => setTimeout(resolve, 5))
    const failed = options.fail?.(path)
    if (failed) return Response.json({ status: { error_message: 'down' } }, { status: failed })
    if (path.includes('/tokens/multi/')) {
      const addresses = url.pathname.split('/').at(-1)!.split(',')
      return Response.json({
        data: addresses.map((address) => ({ attributes: { address, symbol: address.toUpperCase(), name: address, coingecko_coin_id: null, image_url: null, price_usd: '1', total_reserve_in_usd: '5000', volume_usd: { h24: '10' } } })),
      })
    }
    if (path.endsWith('/info')) return Response.json({ data: { attributes: { categories: ['Cat'], holders: { count: 4200 } } } })
    if (path.includes('/coins/markets')) return Response.json([{ id: `${url.searchParams.get('category')}-1` }])
    if (path.includes('/market_chart/range')) return Response.json({ prices: [[Date.UTC(2026, 0, 1), 100], [Date.UTC(2026, 1, 1), 50]] })
    if (path.includes('/market_chart')) return Response.json({ prices: [[Date.UTC(2024, 11, 17), 0.03]] })
    return Response.json({})
  }) as typeof fetch
  const coingecko = new Coingecko({ apiKey: 'k', fetchFn, sleep: async () => {}, maxPerMinute: 1_000_000 })
  return { coingecko, state }
}

test('token info: recaps that ask for the same token at once pay one call', async () => {
  const { coingecko, state } = fakeCoingecko()
  const infos = new TokenInfos({ coingecko, store: new MemoryStore() })
  const a = { calls: 0 }
  const b = { calls: 0 }
  const [first, second] = await Promise.all([infos.infos(['mew', 'wif'], a), infos.infos(['wif', 'mew', 'bonk'], b)])
  assert.deepEqual(first.get('mew'), second.get('mew'))
  assert.deepEqual(second.get('wif'), { address: 'wif', tags: ['Cat'], holders: 4200 })
  assert.equal(state.paths.length, 3)
  // The recap that asked first paid for the shared tokens.
  assert.equal(a.calls + b.calls, 3)
})

test('token info: a shared call that fails is an error for everyone, nothing is kept, the next ask pays again', async () => {
  let down = true
  const { coingecko, state } = fakeCoingecko({ fail: (path) => (down && path.endsWith('/info') ? 500 : null) })
  const store = new MemoryStore()
  const infos = new TokenInfos({ coingecko, store })
  const results = await Promise.allSettled([infos.infos(['mew'], { calls: 0 }), infos.infos(['mew'], { calls: 0 })])
  for (const result of results) {
    assert.equal(result.status, 'rejected')
    assert.ok((result as PromiseRejectedResult).reason instanceof CoingeckoError)
  }
  // Five tries of one call, not of two.
  assert.equal(state.paths.length, 5)
  assert.equal((await store.getMany(['info:mew'])).size, 0)
  down = false
  assert.deepEqual((await infos.infos(['mew'], { calls: 0 })).get('mew'), { address: 'mew', tags: ['Cat'], holders: 4200 })
  assert.equal(state.paths.length, 6)
})

test('token info: when the recap that asked first is out of calls, the one that waited asks with its own', async () => {
  const { coingecko, state } = fakeCoingecko()
  const infos = new TokenInfos({ coingecko, store: new MemoryStore() })
  const full = { calls: 3, max: 3 }
  const free = { calls: 0 }
  const [first, second] = await Promise.allSettled([infos.infos(['mew'], full), infos.infos(['mew'], free)])
  assert.equal(first.status, 'rejected')
  assert.ok((first as PromiseRejectedResult).reason instanceof CallCapError)
  assert.equal(second.status, 'fulfilled')
  assert.equal((second as PromiseFulfilledResult<Map<string, unknown>>).value.get('mew') !== undefined, true)
  assert.equal(free.calls, 1)
  assert.equal(state.paths.length, 1)
})

test('first prices: recaps share the call for a coin', async () => {
  const { coingecko, state } = fakeCoingecko()
  const infos = new TokenInfos({ coingecko, store: new MemoryStore(), year: 2026, now: () => Date.UTC(2026, 11, 13) })
  const [a, b] = await Promise.all([infos.firstPrices(['pudgy-penguins'], { calls: 0 }), infos.firstPrices(['pudgy-penguins'], { calls: 0 })])
  assert.equal(a.get('pudgy-penguins'), Date.UTC(2024, 11, 17) / 1000)
  assert.equal(b.get('pudgy-penguins'), Date.UTC(2024, 11, 17) / 1000)
  assert.equal(state.paths.length, 1)
})

test('token facts: the tokens of recaps that run at once go in one call of 50', async () => {
  const { coingecko, state } = fakeCoingecko()
  const tokens = new Tokens({ coingecko, store: new MemoryStore(), batchWaitMs: 20 })
  const a = { calls: 0 }
  const b = { calls: 0 }
  const first = Array.from({ length: 20 }, (_, i) => `a${i}`)
  const second = [...Array.from({ length: 20 }, (_, i) => `b${i}`), 'a3']
  const [fa, fb] = await Promise.all([tokens.facts(first, a), tokens.facts(second, b)])
  assert.equal(state.paths.length, 1)
  assert.equal(a.calls + b.calls, 1)
  assert.equal(fa.get('a3')!.symbol, 'A3')
  assert.equal(fb.get('a3')!.symbol, 'A3')
  assert.equal(fb.get('b19')!.symbol, 'B19')
  // Full calls still go at once, 50 at a time.
  const many = Array.from({ length: 120 }, (_, i) => `m${i}`)
  await tokens.facts(many, a)
  assert.equal(state.paths.length, 4)
})

test('token facts: a shared call that fails is an error for every recap in it, and nothing is kept', async () => {
  let down = true
  const { coingecko } = fakeCoingecko({ fail: (path) => (down && path.includes('/tokens/multi/') ? 503 : null) })
  const store = new MemoryStore()
  const tokens = new Tokens({ coingecko, store, batchWaitMs: 10 })
  const results = await Promise.allSettled([tokens.facts(['x1', 'x2'], { calls: 0 }), tokens.facts(['x2', 'x3'], { calls: 0 })])
  for (const result of results) assert.equal(result.status, 'rejected')
  assert.equal((await store.getMany(['token:x1', 'token:x2', 'token:x3'])).size, 0)
  down = false
  const again = await tokens.facts(['x1', 'x2', 'x3'], { calls: 0 })
  assert.equal(again.get('x2')!.known, true)
})

test('token facts: a shared call is charged to a recap that may still make calls', async () => {
  const { coingecko, state } = fakeCoingecko()
  const tokens = new Tokens({ coingecko, store: new MemoryStore(), batchWaitMs: 20 })
  const full = { calls: 5, max: 5 }
  const free = { calls: 0, max: 100 }
  const [a, b] = await Promise.allSettled([tokens.facts(['p1'], full), tokens.facts(['p2'], free)])
  assert.equal(a.status, 'fulfilled')
  assert.equal(b.status, 'fulfilled')
  assert.equal(state.paths.length, 1)
  assert.deepEqual([full.calls, free.calls], [5, 1])
})

test('SOL and stablecoin lists: recaps that need them at once load them once', async () => {
  const { coingecko, state } = fakeCoingecko()
  const tokens = new Tokens({ coingecko, store: new MemoryStore() })
  const [a, b, c] = await Promise.all([tokens.kinds({ calls: 0 }), tokens.kinds({ calls: 0 }), tokens.kinds({ calls: 0 })])
  assert.deepEqual(a, b)
  assert.deepEqual(b, c)
  assert.equal(state.paths.length, 4)
})

test('the $SOL line: its calls count for the day, retries too (audit L2)', async () => {
  let tries = 0
  const fetchFn = (async () => {
    tries++
    if (tries === 1) return Response.json({}, { status: 503 })
    return Response.json({ prices: [[Date.UTC(2026, 0, 1), 100], [Date.UTC(2026, 1, 1), 50]] })
  }) as typeof fetch
  const counted: number[] = []
  const market = new Market({
    coingecko: new Coingecko({ apiKey: 'k', fetchFn, sleep: async () => {} }),
    store: new MemoryStore(),
    now: () => Date.UTC(2026, 1, 2),
    usage: async (calls) => counted.push(calls),
  })
  assert.ok(await market.solYear(2026))
  assert.deepEqual(counted, [2])
  await market.solYear(2026)
  assert.deepEqual(counted, [2])
})
