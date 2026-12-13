import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Coingecko, CoingeckoError } from '../src/coingecko.ts'
import { MemoryStore } from '../src/store.ts'
import { TokenInfos } from '../src/token-info.ts'

function setup() {
  const state = { paths: [] as string[] }
  const fetchFn = (async (input: string | URL | Request) => {
    const url = new URL(String(input))
    state.paths.push(url.pathname)
    // A request Coingecko does not take (a wrong parameter): 400.
    if (url.pathname.includes('/refused')) return Response.json({ status: { error_code: 400, error_message: 'invalid parameter' } }, { status: 400 })
    if (url.pathname.endsWith('/gone/info')) return Response.json({ errors: [{ status: '404', title: 'Not Found' }] }, { status: 404 })
    if (url.pathname.endsWith('/info')) {
      return Response.json({ data: { attributes: { categories: ['Pump Fun', 'Cat'], holders: { count: 4200 }, coingecko_coin_id: null } } })
    }
    if (url.pathname.endsWith('/holders_chart')) {
      assert.equal(url.searchParams.get('days'), 'max')
      return Response.json({ data: { attributes: { token_holders_list: [['2026-02-09T00:00:00.000Z', 320], ['2026-02-02T00:00:00.000Z', 150]] } } })
    }
    if (url.pathname.startsWith('/api/v3/coins/')) return Response.json({ categories: ['DePIN', 'Solana Ecosystem'] })
    return Response.json({})
  }) as typeof fetch
  const coingecko = new Coingecko({ apiKey: 'test-key', fetchFn, sleep: async () => {}, maxPerMinute: 1_000_000 })
  return { infos: new TokenInfos({ coingecko, store: new MemoryStore() }), state }
}

test('token info: tags and holders, one call per token, the second time from the cache', async () => {
  const { infos, state } = setup()
  const counter = { calls: 0 }
  const first = await infos.infos(['mew', 'gone', 'mew'], counter)
  assert.deepEqual(first.get('mew'), { address: 'mew', tags: ['Pump Fun', 'Cat'], holders: 4200 })
  // A token Coingecko does not know is an empty answer and is remembered too.
  assert.deepEqual(first.get('gone'), { address: 'gone', tags: [], holders: null })
  assert.equal(counter.calls, 2)
  await infos.infos(['mew', 'gone'], counter)
  assert.equal(counter.calls, 2)
  assert.equal(state.paths.length, 2)
})

test('coin categories and the holders chart, oldest point first', async () => {
  const { infos } = setup()
  const counter = { calls: 0 }
  assert.deepEqual((await infos.categories(['helium'], counter)).get('helium'), ['DePIN', 'Solana Ecosystem'])
  const chart = (await infos.holderCharts(['mew'], counter)).get('mew')!
  assert.deepEqual(chart, [
    [Date.UTC(2026, 1, 2) / 1000, 150],
    [Date.UTC(2026, 1, 9) / 1000, 320],
  ])
  assert.equal(counter.calls, 2)
})

test('with a year, what was read about a token stays to the end of that year', async () => {
  let clock = Date.UTC(2026, 11, 11, 12)
  const state = { calls: 0 }
  const fetchFn = (async () => {
    state.calls++
    return Response.json({ data: { attributes: { categories: ['Cat'], holders: { count: 4200 } } } })
  }) as typeof fetch
  const coingecko = new Coingecko({ apiKey: 'test-key', fetchFn, sleep: async () => {}, maxPerMinute: 1_000_000 })
  const kept = new TokenInfos({ coingecko, store: new MemoryStore(() => clock), year: 2026, now: () => clock })
  await kept.infos(['mew'])
  clock = Date.UTC(2026, 11, 31, 23, 59)
  await kept.infos(['mew'])
  assert.equal(state.calls, 1, 'not asked again in the year')
  clock = Date.UTC(2027, 0, 1, 0, 1)
  await kept.infos(['mew'])
  assert.equal(state.calls, 2, 'asked again when the year is over')
  // After the year the old time applies: 24 hours.
  clock += 23 * 60 * 60 * 1000
  await kept.infos(['mew'])
  assert.equal(state.calls, 2)
  clock += 2 * 60 * 60 * 1000
  await kept.infos(['mew'])
  assert.equal(state.calls, 3)
})


test('the first price of a listed coin, one call per coin, kept; a coin without a chart has none', async () => {
  const state = { paths: [] as string[] }
  const fetchFn = (async (input: string | URL | Request) => {
    const url = new URL(String(input))
    state.paths.push(url.pathname)
    assert.equal(url.searchParams.get('days'), 'max')
    if (url.pathname.includes('/gone/')) return Response.json({ error: 'coin not found' }, { status: 404 })
    if (url.pathname.includes('/empty/')) return Response.json({ prices: [] })
    return Response.json({ prices: [[Date.UTC(2024, 11, 18), 0.03], [Date.UTC(2024, 11, 17, 6), 0.04], [Date.UTC(2026, 11, 13), 0.01]] })
  }) as typeof fetch
  const coingecko = new Coingecko({ apiKey: 'test-key', fetchFn, sleep: async () => {}, maxPerMinute: 1_000_000 })
  const infos = new TokenInfos({ coingecko, store: new MemoryStore() })
  const counter = { calls: 0 }
  const first = await infos.firstPrices(['pudgy-penguins', 'gone', 'empty', 'pudgy-penguins'], counter)
  assert.equal(first.get('pudgy-penguins'), Date.UTC(2024, 11, 17, 6) / 1000, 'the earliest point, whatever the order')
  assert.equal(first.get('gone'), null)
  assert.equal(first.get('empty'), null)
  assert.ok(state.paths.every((path) => path.endsWith('/market_chart')))
  assert.equal(counter.calls, 3)
  const again = await infos.firstPrices(['pudgy-penguins', 'gone'], counter)
  assert.equal(again.get('pudgy-penguins'), Date.UTC(2024, 11, 17, 6) / 1000)
  assert.equal(again.get('gone'), null)
  assert.equal(counter.calls, 3, 'from the cache, the coins without a chart too')
})

test('a 400 is an error and is not kept: only a 404 is an empty answer', async () => {
  const { infos, state } = setup()
  const counter = { calls: 0 }
  await assert.rejects(infos.infos(['refused'], counter), (error) => error instanceof CoingeckoError && error.status === 400)
  await assert.rejects(infos.firstPrices(['refused-coin'], counter), (error) => error instanceof CoingeckoError && error.status === 400)
  // Nothing was kept: the next recap asks again.
  await assert.rejects(infos.infos(['refused'], counter), CoingeckoError)
  assert.equal(state.paths.filter((path) => path.includes('/refused')).length, 3)
  // A 404 still is an empty answer, kept like any answer.
  assert.deepEqual((await infos.infos(['gone'], counter)).get('gone'), { address: 'gone', tags: [], holders: null })
  await infos.infos(['gone'], counter)
  assert.equal(state.paths.filter((path) => path.endsWith('/gone/info')).length, 1)
})
