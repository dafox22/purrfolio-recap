import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Coingecko } from '../src/coingecko.ts'
import { MemoryStore } from '../src/store.ts'
import { kindFinder, Tokens, TOKENS_PER_CALL } from '../src/tokens.ts'

const HOUR = 60 * 60 * 1000

function setup() {
  const state = { now: Date.UTC(2026, 11, 9), multi: [] as string[][], lists: [] as string[] }
  const fetchFn = (async (input: string | URL | Request) => {
    const url = new URL(String(input))
    if (url.pathname.includes('/tokens/multi/')) {
      const addresses = url.pathname.split('/').at(-1)!.split(',')
      state.multi.push(addresses)
      assert.equal(url.searchParams.get('include'), 'top_pools')
      return Response.json({
        data: addresses
          .filter((address) => !address.startsWith('ghost'))
          .map((address) => ({
            attributes: { address, symbol: address.toUpperCase(), name: `Token ${address}`, coingecko_coin_id: address === 'jito' ? 'jito-staked-sol' : null, image_url: address === 't8' ? 'missing.png' : `https://images.test/${address}.png`, price_usd: '2.5', total_reserve_in_usd: '1000.5', volume_usd: { h24: '40' } },
            relationships: { top_pools: { data: [{ id: `pool_${address}`, type: 'pool' }] } },
          })),
        included: addresses.map((address) => ({ id: `pool_${address}`, attributes: { pool_created_at: '2024-03-19T03:11:43Z' } })),
      })
    }
    const category = url.searchParams.get('category')!
    state.lists.push(`${category}:${url.searchParams.get('page')}`)
    if (category === 'stablecoins' && url.searchParams.get('page') === '1') return Response.json(Array.from({ length: 250 }, (_, i) => ({ id: i === 0 ? 'usd-coin' : `stable${i}` })))
    if (category === 'stablecoins') return Response.json([{ id: 'tether' }])
    if (category === 'liquid-staked-sol') return Response.json([{ id: 'jito-staked-sol' }])
    return Response.json([])
  }) as typeof fetch
  const coingecko = new Coingecko({ apiKey: 'k', fetchFn, maxPerMinute: 1_000_000 })
  return { state, tokens: new Tokens({ coingecko, store: new MemoryStore(() => state.now) }) }
}

test('tokens are asked for 50 at a time and their facts are read', async () => {
  const { state, tokens } = setup()
  const addresses = Array.from({ length: 120 }, (_, i) => `t${i}`)
  const counter = { calls: 0 }
  const facts = await tokens.facts([...addresses, 't0'], counter)
  assert.deepEqual(state.multi.map((batch) => batch.length), [TOKENS_PER_CALL, TOKENS_PER_CALL, 20])
  assert.equal(counter.calls, 3)
  assert.deepEqual(facts.get('t7'), {
    address: 't7',
    known: true,
    symbol: 'T7',
    name: 'Token t7',
    coinId: null,
    imageUrl: 'https://images.test/t7.png',
    priceUsd: 2.5,
    liquidityUsd: 1000.5,
    volume24hUsd: 40,
    poolCreatedAt: Date.UTC(2024, 2, 19, 3, 11, 43) / 1000,
  })
  // A token without a logo: Coingecko says "missing.png".
  assert.equal(facts.get('t8')!.imageUrl, null)
})

test('cached tokens cost no call, until they are 12 hours old', async () => {
  const { state, tokens } = setup()
  await tokens.facts(['a', 'b'])
  await tokens.facts(['a', 'b', 'c'])
  assert.deepEqual(state.multi, [['a', 'b'], ['c']])
  state.now += 13 * HOUR
  await tokens.facts(['a'])
  assert.equal(state.multi.length, 3)
})

test('a token Coingecko does not know is remembered as unknown', async () => {
  const { state, tokens } = setup()
  const facts = await tokens.facts(['ghost1', 'a'])
  assert.equal(facts.get('ghost1')?.known, false)
  assert.equal(facts.get('ghost1')?.symbol, null)
  await tokens.facts(['ghost1'])
  assert.equal(state.multi.length, 1)
})

test('SOL and stablecoin lists are read once a day, page by page', async () => {
  const { state, tokens } = setup()
  const kinds = await tokens.kinds()
  await tokens.kinds()
  assert.deepEqual(state.lists.sort(), ['liquid-restaked-sol:1', 'liquid-staked-sol:1', 'stablecoins:1', 'stablecoins:2', 'yield-bearing-stablecoins:1'])
  assert.ok(kinds.stable.includes('usd-coin') && kinds.stable.includes('tether'))
  assert.deepEqual(kinds.sol, ['jito-staked-sol'])
})

test('a token is SOL, a stablecoin or a token', async () => {
  const { tokens } = setup()
  const facts = await tokens.facts(['jito', 'bonk'])
  const kindOf = kindFinder(facts, { sol: ['jito-staked-sol'], stable: ['usd-coin'] })
  assert.equal(kindOf('So11111111111111111111111111111111111111112'), 'sol')
  assert.equal(kindOf('jito'), 'sol')
  assert.equal(kindOf('bonk'), 'token')
  assert.equal(kindOf('never-seen'), 'token')
})
