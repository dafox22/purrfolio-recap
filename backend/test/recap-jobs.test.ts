import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Auth } from '../src/auth.ts'
import { CallCapError, Coingecko } from '../src/coingecko.ts'
import { MemoryJobStore } from '../src/job-store.ts'
import { Market } from '../src/market.ts'
import { canonicalTimeZone, DAY_MAX_CALLS, EXAMPLE_WALLET, JOB_MAX_CALLS, MAX_PARTIAL_TRIES, MONTH_MAX_CALLS, nextPollMs, NO_SEEKER_SHARE, OWNER_MAX_DAY_CALLS, RecapJobs, RecapRefused } from '../src/recap-jobs.ts'
import { createApp, MAX_DRAIN_HOPS, publicJob } from '../src/routes.ts'
import { PUSH_DONE, PUSH_READY, type PushMessage, type PushSender } from '../src/push.ts'
import { MemoryStore } from '../src/store.ts'
import { TokenInfos } from '../src/token-info.ts'
import { STORY_VERSION } from '../src/story.ts'
import { Tokens } from '../src/tokens.ts'
import { MAX_PAGES_PER_WINDOW, MAX_ROWS_PER_YEAR, PAGE_SIZE, yearWindows } from '../src/trades.ts'

const NOW = Date.UTC(2026, 11, 9, 18, 0, 0)
const DAY = 24 * 60 * 60
const WALLET = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const OTHER = 'So11111111111111111111111111111111111111112'

interface FakeTrade {
  wallet: string
  time: number
  tx: string
  from?: string
  to?: string
  usd?: number
}

// One tokens/multi call for the two tokens, and one page for each of the four category lists.
const TOKEN_CALLS = 5
// The trades of these tests are in January, so the newest 30 days of a wallet are empty and one
// wallet PnL call asks whether it ever traded before the older windows are read.
const QUIET_CHECK = 1
const COIN_IDS: Record<string, string> = { usdc: 'usd-coin', usdt: 'tether' }
// Tokens Coingecko knows by ticker only.
const TICKERS: Record<string, string> = { jup: 'JUP', wif: 'WIF', bonk: 'BONK', mew: 'MEW', popcat: 'POPCAT', pengu: 'PENGU' }
// Listed coins that are tokens (not stablecoins), with the day Coingecko first priced them.
const LISTED: Record<string, string> = { pengu: 'pudgy-penguins' }
const FIRST_PRICES: Record<string, number> = { 'pudgy-penguins': Date.UTC(2024, 11, 17) }
// The one top pool tokens/multi gives. $PENGU's is far younger than $PENGU, like on Coingecko.
const POOLS: Record<string, number> = { jup: Date.UTC(2024, 2, 19), wif: Date.UTC(2023, 10, 20), pengu: Date.UTC(2026, 4, 1) }
// Onchain tags by token, for the DNA.
const TAGS: Record<string, string[]> = { jup: ['Perpetuals Platforms'], wif: ['Dog'], bonk: ['Dog'], mew: ['Cat'], popcat: ['Cat'] }

// A stand in for Coingecko wallet trades: filters by wallet and window, pages by cursor.
// chartFailures: so many price chart requests answer 500 first (five is one call after its retries).
// now: the clock of Coingecko, for tests whose time moves past NOW.
function fakeCoingecko(trades: FakeTrade[], options: { endless?: boolean; failFirst?: number; chartFailures?: number; now?: () => number } = {}) {
  const now = options.now ?? (() => NOW)
  let failures = options.failFirst ?? 0
  let chartFailures = options.chartFailures ?? 0
  // down: every request answers 429, as when Coingecko is busy for longer than the retries.
  const state = { requests: 0, keySeen: '', asked: [] as string[], served: 0, down: false, pnl: [] as string[] }
  const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
    state.requests++
    state.keySeen = (init?.headers as Record<string, string>)['x-cg-pro-api-key']
    if (failures > 0 || state.down) {
      if (failures > 0) failures--
      return new Response('busy', { status: 429 })
    }
    const url = new URL(String(input))
    if (url.pathname.includes('/tokens/multi/')) {
      const addresses = url.pathname.split('/').at(-1)!.split(',')
      const data = addresses
        .filter((address) => COIN_IDS[address] || TICKERS[address])
        .map((address) => ({
          attributes: { address, symbol: TICKERS[address] ?? address.toUpperCase(), coingecko_coin_id: COIN_IDS[address] ?? LISTED[address] ?? null, total_reserve_in_usd: '50000', volume_usd: { h24: '900' } },
          relationships: { top_pools: { data: POOLS[address] ? [{ id: `pool_${address}` }] : [] } },
        }))
      const included = addresses.filter((address) => POOLS[address]).map((address) => ({ id: `pool_${address}`, attributes: { pool_created_at: new Date(POOLS[address]).toISOString() } }))
      return Response.json({ data, included })
    }
    if (/\/coins\/[^/]+$/.test(url.pathname) && !url.pathname.endsWith('/markets')) return Response.json({ categories: ['Meme'] })
    if (url.pathname.endsWith('/market_chart')) {
      if (chartFailures > 0) {
        chartFailures--
        return new Response('down', { status: 500 })
      }
      const first = FIRST_PRICES[url.pathname.split('/').at(-2)!]
      return Response.json({ prices: first ? [[first, 0.03], [now(), 0.01]] : [] })
    }
    if (url.pathname.endsWith('/info')) {
      const address = url.pathname.split('/').at(-2)!
      return Response.json({ data: { attributes: { categories: TAGS[address] ?? [], holders: { count: 5000 } } } })
    }
    if (url.pathname.endsWith('/holders_chart')) {
      return Response.json({ data: { attributes: { token_holders_list: [[new Date(Date.UTC(2025, 11, 29)).toISOString(), 400], [new Date(Date.UTC(2026, 0, 5)).toISOString(), 900]] } } })
    }
    if (url.pathname.endsWith('/global/fear_and_greed_chart')) {
      return Response.json({ fear_and_greed: [[Date.UTC(2026, 0, 1), 64, 'greed']] })
    }
    if (url.pathname.endsWith('/coins/markets')) {
      return Response.json(url.searchParams.get('category') === 'stablecoins' ? Object.values(COIN_IDS).map((id) => ({ id })) : [])
    }
    if (url.pathname.endsWith('/pnl')) {
      // Like Coingecko: all time, every token the wallet ever traded.
      const wallet = url.pathname.split('/').at(-2)!
      state.pnl.push(wallet)
      assert.equal(url.searchParams.get('networks'), 'solana')
      const tokens = [...new Set(trades.filter((trade) => trade.wallet === wallet).flatMap((trade) => [trade.from ?? 'a', trade.to ?? 'b']))]
      const stats = tokens.slice(0, Number(url.searchParams.get('per_page') ?? 100)).map((address) => ({ network: 'solana', address }))
      return Response.json({ data: { attributes: { total_tokens: tokens.length, networks: [{ network: 'solana', tokens: tokens.length }], token_stats: stats } } })
    }
    const wallet = url.pathname.split('/')[7]
    state.asked.push(wallet)
    const from = Number(url.searchParams.get('from'))
    const to = Number(url.searchParams.get('to'))
    assert.ok(to - from <= 30 * DAY, 'window is 30 days at most')
    assert.ok(to * 1000 <= now(), 'to is not in the future')
    assert.equal(url.searchParams.get('per_page'), String(PAGE_SIZE))
    if (options.endless) {
      const data = Array.from({ length: PAGE_SIZE }, (_, i) => row({ wallet, time: from + i, tx: `tx${state.requests}_${i}` }, state.requests * 1000 + i))
      return Response.json({ data, meta: { next_cursor: 'more' } })
    }
    const rows = trades
      .map((trade, index) => ({ trade, index }))
      // Like Coingecko: from and to are both inclusive (to the second).
      .filter(({ trade }) => trade.wallet === wallet && trade.time >= from && trade.time <= to)
      .sort((a, b) => b.trade.time - a.trade.time)
    const offset = Number(url.searchParams.get('cursor') ?? 0)
    const page = rows.slice(offset, offset + PAGE_SIZE)
    state.served += page.length
    const next = offset + PAGE_SIZE < rows.length ? String(offset + PAGE_SIZE) : null
    return Response.json({ data: page.map(({ trade, index }) => row(trade, index)), meta: { next_cursor: next } })
  }) as typeof fetch
  const coingecko = new Coingecko({ apiKey: 'test-key', fetchFn, sleep: async () => {}, now, maxPerMinute: 1_000_000 })
  return { coingecko, state }
}

function row(trade: FakeTrade, index: number) {
  return {
    id: `solana_${index}`,
    type: 'trade',
    attributes: {
      tx_hash: trade.tx,
      tx_from_address: trade.wallet,
      block_timestamp: new Date(trade.time * 1000).toISOString(),
      pool_dex: 'orca',
      from_token_address: trade.from ?? 'a',
      to_token_address: trade.to ?? 'b',
      from_token_amount: '1',
      to_token_amount: '2',
      price_from_in_usd: String(trade.usd ?? 10),
      price_to_in_usd: String((trade.usd ?? 10) / 2),
      volume_in_usd: String(trade.usd ?? 10),
      is_anomalous: false,
    },
  }
}

const jan = (day: number, hour = 12) => Date.UTC(2026, 0, day, hour) / 1000

function setup(fake: ReturnType<typeof fakeCoingecko>, options: { workBudgetMs?: number; clock?: () => number; mood?: boolean; infos?: boolean; keepBotVerdicts?: boolean; push?: PushSender; firstPricesCap?: boolean } = {}) {
  const clock = options.clock ?? (() => NOW)
  const lines: string[] = []
  const cache = new MemoryStore(clock)
  const store = new MemoryJobStore(clock, cache)
  const tokens = new Tokens({ coingecko: fake.coingecko, store: cache })
  const market = options.mood ? new Market({ coingecko: fake.coingecko, store: cache, now: clock }) : undefined
  const infos = options.infos ? new TokenInfos({ coingecko: fake.coingecko, store: cache, year: 2026, now: clock }) : undefined
  // The recap reaches its ceiling of calls when it asks for the first prices.
  if (infos && options.firstPricesCap) {
    infos.firstPrices = async () => {
      throw new CallCapError()
    }
  }
  const jobs = new RecapJobs({ coingecko: fake.coingecko, tokens, market, infos, cache, store, now: clock, log: (line) => lines.push(line), workBudgetMs: options.workBudgetMs, keepBotVerdicts: options.keepBotVerdicts, push: options.push })
  return { jobs, store, lines, cache }
}

async function run(trades: FakeTrade[], wallets = [WALLET], options: Parameters<typeof fakeCoingecko>[1] = {}) {
  const fake = fakeCoingecko(trades, options)
  const { jobs, store, lines } = setup(fake)
  const started = await jobs.start(wallets[0], wallets, 'UTC')
  await jobs.idle()
  const job = (await jobs.get(started.id))!
  return { job, jobs, store, lines, ...fake }
}

test('windows cover the year up to now, 30 days each', () => {
  const windows = yearWindows(2026, NOW)
  assert.equal(windows[0].from, Date.UTC(2026, 0, 1) / 1000)
  assert.equal(windows.at(-1)!.to, NOW / 1000 - 60)
  for (let i = 1; i < windows.length; i++) assert.equal(windows[i].from, windows[i - 1].to)
  assert.ok(windows.every((window) => window.to - window.from <= 30 * DAY))
  assert.equal(yearWindows(2026, Date.UTC(2027, 5, 1)).at(-1)!.to, Date.UTC(2027, 0, 1) / 1000)
})

test('a row exactly where two windows meet comes twice and is counted once', async () => {
  const edge = yearWindows(2026, NOW)[1].from
  const trades = [...Array.from({ length: 11 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)) + i, tx: `tx${i}` })), { wallet: WALLET, time: edge, tx: 'edge' }]
  const { job, state } = await run(trades)
  assert.equal(state.served, 13, 'both windows return the row on their edge')
  assert.equal(job.rows, 12)
  assert.equal(job.summary?.trades, 12)
})

test('enough trades on enough days is ready', async () => {
  const trades = Array.from({ length: 12 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)), tx: `tx${i}` }))
  const { job, lines } = await run(trades)
  assert.equal(job.status, 'ready')
  assert.deepEqual(job.summary, { trades: 12, activeDays: 6, readAt: NOW })
  assert.equal(job.calls, yearWindows(2026, NOW).length + QUIET_CHECK + TOKEN_CALLS)
  assert.ok(lines.some((line) => line.startsWith('recap ready: wallets=1 calls=')))
})

test('rows of one routed swap count as one trade', async () => {
  const trades = Array.from({ length: 30 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)), tx: `tx${Math.floor(i / 5)}` }))
  const { job } = await run(trades)
  assert.equal(job.summary?.trades, 6)
  assert.equal(job.status, 'not_enough_data')
})

test('under 10 trades or under 5 active days is not enough data', async () => {
  const few = Array.from({ length: 9 }, (_, i) => ({ wallet: WALLET, time: jan(1 + i), tx: `tx${i}` }))
  assert.equal((await run(few)).job.status, 'not_enough_data')
  const oneDay = Array.from({ length: 40 }, (_, i) => ({ wallet: WALLET, time: jan(3, i % 24), tx: `tx${i}` }))
  assert.equal((await run(oneDay)).job.status, 'not_enough_data')
  assert.equal((await run([])).job.status, 'not_enough_data')
})

test('dust and stablecoin swaps do not count as trades', async () => {
  const real = Array.from({ length: 9 }, (_, i) => ({ wallet: WALLET, time: jan(1 + i), tx: `real${i}` }))
  const dust = Array.from({ length: 5 }, (_, i) => ({ wallet: WALLET, time: jan(10 + i), tx: `dust${i}`, usd: 2 }))
  const stable = Array.from({ length: 5 }, (_, i) => ({ wallet: WALLET, time: jan(15 + i), tx: `stable${i}`, from: 'usdc', to: 'usdt' }))
  const { job } = await run([...real, ...dust, ...stable])
  assert.deepEqual(job.summary, { trades: 9, activeDays: 9, readAt: NOW })
  assert.equal(job.status, 'not_enough_data')
  const enough = await run([...real, ...dust, ...stable, { wallet: WALLET, time: jan(25), tx: 'one-more' }])
  assert.equal(enough.job.status, 'ready')
})

test('wallets are counted together', async () => {
  const trades = [
    ...Array.from({ length: 6 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 3)), tx: `a${i}` })),
    ...Array.from({ length: 6 }, (_, i) => ({ wallet: OTHER, time: jan(10 + (i % 3)), tx: `b${i}` })),
  ]
  assert.equal((await run(trades, [WALLET])).job.status, 'not_enough_data')
  const both = await run(trades, [WALLET, OTHER])
  assert.equal(both.job.status, 'ready')
  assert.deepEqual(both.job.summary, { trades: 12, activeDays: 6, readAt: NOW })
})

test('a wallet with more than one page is read to the end', async () => {
  const trades = Array.from({ length: 700 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 20), i % 24) + i, tx: `tx${i}` }))
  const { job } = await run(trades)
  assert.equal(job.summary?.trades, 700)
})

test('a wallet that fills 40 pages in one window gets the bot answer', async () => {
  const { job, lines, state } = await run([], [WALLET], { endless: true })
  assert.equal(job.status, 'bot')
  assert.equal(job.botWallet, WALLET)
  assert.ok(lines.includes('bot cap hit: 1 of 1 recaps this month'))
  assert.ok(state.requests >= MAX_PAGES_PER_WINDOW)
  assert.ok(lines.every((line) => !line.includes(WALLET)), 'no address in the logs')
})

// The bot verdict kept to the end of the year (audit M1): off unless switched on.
async function botTwice(keepBotVerdicts: boolean | undefined, cacheFails: { read?: boolean; write?: boolean } = {}) {
  const fake = fakeCoingecko([], { endless: true })
  const { jobs, cache, lines } = setup(fake, { keepBotVerdicts })
  const first = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  const before = fake.state.requests
  if (cacheFails.read) cache.getMany = async () => Promise.reject(new Error('db down'))
  if (cacheFails.write) cache.setMany = async () => Promise.reject(new Error('db down'))
  const second = await jobs.start(WALLET, [WALLET], 'Europe/Prague')
  await jobs.idle()
  return { first: (await jobs.get(first.id))!, second: (await jobs.get(second.id))!, again: fake.state.requests - before, cache, lines }
}

test('off by default: a bot wallet is read again in the next recap, and no verdict is kept', async () => {
  const { first, second, again, cache } = await botTwice(undefined)
  assert.equal(first.status, 'bot')
  assert.equal(second.status, 'bot')
  assert.ok(again >= MAX_PAGES_PER_WINDOW)
  assert.equal((await cache.getMany([`bot:2026:${WALLET}`])).size, 0)
  assert.equal((await botTwice(false)).again >= MAX_PAGES_PER_WINDOW, true)
})

test('switched on: a bot wallet is kept as a bot to the end of the year and costs no call again', async () => {
  const { first, second, again, cache, lines } = await botTwice(true)
  assert.equal(first.status, 'bot')
  assert.equal(second.status, 'bot')
  assert.equal(second.botWallet, WALLET)
  assert.equal(second.calls, 0)
  assert.equal(again, 0)
  assert.equal((await cache.getMany([`bot:2026:${WALLET}`])).get(`bot:2026:${WALLET}`), true)
  assert.ok(lines.every((line) => !line.includes(WALLET)), 'no address in the logs')
})

test('switched on, with the cache down: the wallet is read again and the recap still ends as bot', async () => {
  const read = await botTwice(true, { read: true })
  assert.equal(read.second.status, 'bot')
  assert.ok(read.again >= MAX_PAGES_PER_WINDOW)
  assert.ok(read.lines.includes('a kept wallet was not read'))
  const write = await botTwice(true, { write: true })
  assert.equal(write.second.status, 'bot')
  assert.equal(write.again, 0)
})

test('switched on: a wallet that is no bot is not marked', async () => {
  const fake = fakeCoingecko(Array.from({ length: 12 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)), tx: `ok${i}` })))
  const { jobs, cache } = setup(fake, { keepBotVerdicts: true })
  const started = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  assert.equal((await jobs.get(started.id))!.status, 'ready')
  assert.equal((await cache.getMany([`bot:2026:${WALLET}`])).size, 0)
})

test('a wallet with more than 25,000 rows in the year gets the bot answer too', async () => {
  // Spread over 300 days: no window comes near its own cap.
  const count = MAX_ROWS_PER_YEAR + 600
  const spread = (300 * DAY) / count
  const busy = Array.from({ length: count }, (_, i) => ({ wallet: WALLET, time: jan(1, 0) + Math.floor(i * spread), tx: `tx${i}` }))
  const { job } = await run(busy)
  assert.equal(job.status, 'bot')
  assert.equal(job.botWallet, WALLET)
  const under = await run(busy.slice(0, MAX_ROWS_PER_YEAR - 600))
  assert.equal(under.job.status, 'ready')
})

test('a busy answer is retried, and the key goes in the header only', async () => {
  const trades = Array.from({ length: 12 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)), tx: `tx${i}` }))
  const { job, state } = await run(trades, [WALLET], { failFirst: 3 })
  assert.equal(job.status, 'ready')
  assert.equal(state.keySeen, 'test-key')
  assert.equal(job.calls, yearWindows(2026, NOW).length + QUIET_CHECK + 3 + TOKEN_CALLS)
})

test('the same wallet set reuses its job', async () => {
  const { jobs } = setup(fakeCoingecko([]))
  const first = await jobs.start(WALLET, [WALLET, OTHER], 'UTC')
  assert.equal((await jobs.start(WALLET, [WALLET, OTHER], 'UTC')).id, first.id)
  assert.equal((await jobs.start(WALLET, [OTHER, WALLET], 'UTC')).id, first.id)
  assert.notEqual((await jobs.start(WALLET, [WALLET], 'UTC')).id, first.id)
  assert.notEqual((await jobs.start(OTHER, [WALLET, OTHER], 'UTC')).id, first.id, 'another owner gets a job of their own')
  await jobs.idle()
})

test('a job that ran out of time is carried on by the next poll, wallet by wallet', async () => {
  const trades = [
    ...Array.from({ length: 6 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 3)), tx: `a${i}` })),
    ...Array.from({ length: 6 }, (_, i) => ({ wallet: OTHER, time: jan(10 + (i % 3)), tx: `b${i}` })),
  ]
  // Every look at the clock moves it on, so each worker is out of time after its first wallet.
  let clock = NOW - 10 * 60_000
  const fake = fakeCoingecko(trades)
  const { jobs, store, lines } = setup(fake, { workBudgetMs: 1, clock: () => (clock += 5) })
  const started = await jobs.start(WALLET, [WALLET, OTHER], 'UTC')
  await jobs.idle()
  const paused = (await store.get(started.id))!
  assert.equal(paused.status, 'running')
  assert.equal(paused.done, 1)
  assert.equal((await store.parts(started.id)).length, 1)
  const callsSoFar = fake.state.requests
  const pausedAt = clock

  await jobs.get(started.id)
  await jobs.idle()
  const finished = (await store.get(started.id))!
  assert.equal(finished.status, 'ready')
  assert.deepEqual([finished.summary?.trades, finished.summary?.activeDays], [12, 6])
  // The read time is that of the first wallet, which the first worker read.
  assert.ok(finished.summary!.readAt! > started.createdAt && finished.summary!.readAt! < pausedAt)
  assert.equal(finished.claims, 2)
  assert.equal(finished.calls, fake.state.requests)
  // The second worker read only the second wallet: its windows, nothing of the first wallet again.
  assert.equal(fake.state.requests - callsSoFar, yearWindows(2026, NOW - 10 * 60_000).length + QUIET_CHECK)
  assert.deepEqual(await store.parts(started.id), [], 'the saved parts are dropped at the end')
  assert.ok(lines.some((line) => line.startsWith('recap ready: wallets=2 ')))
})

test('a job with a live worker is left alone, a job that keeps dying fails', async () => {
  const { jobs, store } = setup(fakeCoingecko([]))
  const base = { owner: WALLET, key: 'k', wallets: [WALLET], timeZone: 'UTC', createdAt: NOW, done: 0, calls: 0, rows: 0 }
  await store.create({ ...base, id: 'alive', status: 'running', touchedAt: NOW - 5_000, claims: 1 })
  await jobs.get('alive')
  await jobs.idle()
  assert.equal((await store.get('alive'))!.claims, 1)

  await store.create({ ...base, id: 'dying', status: 'running', touchedAt: NOW - 60_000, claims: 8 })
  await jobs.get('dying')
  await jobs.idle()
  assert.equal((await store.get('dying'))!.status, 'failed')
})

test('the place in line counts the unfinished recaps asked for earlier that are still alive', async () => {
  const { jobs, store } = setup(fakeCoingecko([]))
  const base = { owner: OTHER, key: 'k', wallets: [OTHER], timeZone: 'UTC', claims: 1, done: 0, calls: 0, rows: 0 }
  await store.create({ ...base, id: 'older running', status: 'running', createdAt: NOW - 40_000, touchedAt: NOW - 5_000 })
  await store.create({ ...base, id: 'older queued', status: 'queued', createdAt: NOW - 30_000, touchedAt: NOW - 20_000 })
  // Nobody works on this one or asks for it any more: it is not in line.
  await store.create({ ...base, id: 'older left alone', status: 'running', createdAt: NOW - 600_000, touchedAt: NOW - 500_000 })
  await store.create({ ...base, id: 'older ready', status: 'ready', createdAt: NOW - 50_000, touchedAt: NOW - 45_000 })
  await store.create({ ...base, id: 'newer running', status: 'running', createdAt: NOW - 1_000, touchedAt: NOW - 1_000 })
  await store.create({ ...base, id: 'mine', owner: WALLET, status: 'running', createdAt: NOW - 10_000, touchedAt: NOW - 2_000 })

  assert.equal(await jobs.ahead((await store.get('mine'))!), 2)
  assert.equal(await jobs.ahead((await store.get('older running'))!), 0, 'the oldest one has nothing ahead')
  assert.equal(await jobs.ahead((await store.get('older ready'))!), null, 'a finished job has no place')
})

test('a place in line that cannot be read is no place, not a number', async () => {
  const { jobs, store, lines } = setup(fakeCoingecko([]))
  await store.create({ id: 'mine', owner: WALLET, key: 'k', wallets: [WALLET], timeZone: 'UTC', status: 'running', createdAt: NOW, touchedAt: NOW, claims: 1, done: 0, calls: 0, rows: 0 })
  store.ahead = async () => {
    throw new Error('storage is down')
  }
  assert.equal(await jobs.ahead((await store.get('mine'))!), null)
  assert.ok(lines.includes('the place in line was not read'))
})

test('the place in line is counted once per 5 s per job, and not kept after an error', async () => {
  let clock = NOW
  const fake = fakeCoingecko([])
  const { jobs, store } = setup(fake, { clock: () => clock })
  const base = { owner: OTHER, key: 'k', wallets: [OTHER], timeZone: 'UTC', claims: 1, done: 0, calls: 0, rows: 0 }
  await store.create({ ...base, id: 'older', status: 'running', createdAt: NOW - 40_000, touchedAt: NOW })
  await store.create({ ...base, id: 'mine', owner: WALLET, status: 'running', createdAt: NOW - 10_000, touchedAt: NOW })
  let counts = 0
  const count = store.ahead.bind(store)
  store.ahead = async (job, aliveSince) => {
    counts++
    return count(job, aliveSince)
  }
  const mine = (await store.get('mine'))!
  assert.equal(await jobs.ahead(mine), 1)
  clock += 2_000
  assert.equal(await jobs.ahead(mine), 1)
  clock += 2_000
  assert.equal(await jobs.ahead(mine), 1)
  assert.equal(counts, 1, 'three asks in 4 s, one count')
  // The job ahead finishes: within 5 s the old place may still show, after it the new one.
  await store.update('older', { status: 'ready' })
  clock += 1_000
  assert.equal(await jobs.ahead(mine), 0)
  assert.equal(counts, 2)
  // A count that fails is not kept: the next ask counts again.
  store.ahead = async () => {
    counts++
    throw new Error('storage is down')
  }
  clock += 5_000
  assert.equal(await jobs.ahead(mine), null)
  store.ahead = async (job, aliveSince) => {
    counts++
    return count(job, aliveSince)
  }
  assert.equal(await jobs.ahead(mine), 0)
  assert.equal(counts, 4)
})

test('a phone far back in line is told to ask less often', () => {
  assert.equal(nextPollMs(null), 2_000)
  assert.equal(nextPollMs(0), 2_000)
  assert.equal(nextPollMs(9), 2_000)
  assert.equal(nextPollMs(10), 4_000)
  assert.equal(nextPollMs(60), 7_000)
  assert.equal(nextPollMs(5_000), 10_000)
})

test('a ready recap carries its story: the first trade and the mood of that day', async () => {
  const trades = Array.from({ length: 12 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6), 14) + 20 * 60, tx: `tx${i}`, from: 'usdc', to: 'jup' }))
  const fake = fakeCoingecko(trades)
  const { jobs } = setup(fake, { mood: true })
  const started = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  const job = (await jobs.get(started.id))!
  assert.equal(job.status, 'ready')
  assert.equal(job.story?.version, STORY_VERSION)
  assert.deepEqual(job.story?.first, { symbol: 'JUP', time: jan(1, 14) + 20 * 60, month: 0, day: 1, weekday: 4, hour: 14, minute: 20, mood: { value: 64, mood: 'greed' } })
  assert.equal(job.story?.activity?.activeDays, 6)
  assert.equal(job.story?.activity?.trades, 12)
  assert.equal(job.story?.activity?.moodDays, null)
  assert.equal(job.story?.top, null)
  // The story costs one more call (the mood chart); the token facts come from the cache.
  assert.equal(job.calls, yearWindows(2026, NOW).length + QUIET_CHECK + TOKEN_CALLS + 1)
})

test('without the mood chart the recap is still ready, and too little data has no story', async () => {
  const trades = Array.from({ length: 12 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)), tx: `tx${i}`, from: 'usdc', to: 'jup' }))
  const ready = await run(trades)
  assert.equal(ready.job.story?.first?.symbol, 'JUP')
  assert.equal(ready.job.story?.first?.mood, null)
  const few = await run(trades.slice(0, 4))
  assert.equal(few.job.status, 'not_enough_data')
  assert.equal(few.job.story, undefined)
})

test('a recap stored with an older story is computed again', async () => {
  const trades = Array.from({ length: 12 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)), tx: `tx${i}`, from: 'usdc', to: 'jup' }))
  const { job, jobs, store } = await run(trades)
  await store.update(job.id, { story: { version: STORY_VERSION - 1, first: null, activity: null, top: null, hold: null, age: null, dna: null, early: null, standing: null, card: null } })
  const again = await jobs.start(WALLET, [WALLET], 'UTC')
  assert.notEqual(again.id, job.id)
  await jobs.idle()
  assert.equal((await jobs.get(again.id))!.story?.version, STORY_VERSION)
})

test('with categories and holders the story has a DNA and "You were early"', async () => {
  const tokens = ['jup', 'wif', 'bonk', 'mew', 'popcat']
  const trades = Array.from({ length: 15 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)) + i, tx: `tx${i}`, from: 'usdc', to: tokens[i % 5] }))
  const fake = fakeCoingecko(trades)
  const { jobs, lines } = setup(fake, { infos: true })
  const started = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  const job = (await jobs.get(started.id))!
  assert.equal(job.status, 'ready')
  assert.deepEqual(job.story?.dna?.groups, [
    { group: 'cats', trades: 6 },
    { group: 'memes', trades: 6 },
    { group: 'defi', trades: 3 },
  ])
  // Bought in the first days of January at about 400 holders, 5,000 today.
  assert.equal(job.story?.early?.times, 12)
  assert.deepEqual([job.story?.early?.from, job.story?.early?.to], [400, 5000])
  assert.deepEqual([job.story?.standing?.picks, job.story?.standing?.alive], [5, 5])
  assert.equal(job.story?.standing?.tokens.length, 5)
  assert.ok(job.story?.standing?.tokens.every((token) => token.alive && token.symbol))
  // Five token infos and five holder charts on top of the trades and the token facts.
  assert.equal(job.calls, yearWindows(2026, NOW).length + QUIET_CHECK + TOKEN_CALLS + 10)
  assert.equal(lines.some((line) => line.includes('not loaded')), false)
})

test('crypto age: a listed coin is as old as its first price, not as its top pool', async () => {
  const tokens = ['jup', 'wif', 'pengu']
  const trades = Array.from({ length: 12 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)) + i, tx: `tx${i}`, from: 'usdc', to: tokens[i % 3] }))
  // Without the first price $PENGU is left out, not dated by its pool of May 2026 (UI check L7,
  // build 8). Two dated tokens are too few for the screen.
  const before = setup(fakeCoingecko(trades))
  const plain = await before.jobs.start(WALLET, [WALLET], 'UTC')
  await before.jobs.idle()
  assert.equal((await before.jobs.get(plain.id))!.story?.age, null)

  const fake = fakeCoingecko(trades)
  const { jobs, lines } = setup(fake, { infos: true })
  const started = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  const job = (await jobs.get(started.id))!
  assert.deepEqual(job.story?.age, {
    year: 2024,
    tokens: 3,
    oldest: { symbol: 'WIF', year: 2023, image: null },
    youngest: { symbol: 'PENGU', year: 2024, image: null },
  })
  // On top of three token infos, the categories of $PENGU and three holder charts: one price
  // chart, for the one listed coin.
  assert.equal(job.calls, yearWindows(2026, NOW).length + QUIET_CHECK + TOKEN_CALLS + 3 + 1 + 3 + 1)
  assert.equal(lines.some((line) => line.includes('not loaded')), false)
})

test('at the ceiling of calls crypto age uses the first prices in the cache, with no call (N2, build 10)', async () => {
  const tokens = ['jup', 'wif', 'pengu']
  const trades = Array.from({ length: 12 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)) + i, tx: `tx${i}`, from: 'usdc', to: tokens[i % 3] }))
  const fake = fakeCoingecko(trades)
  const { jobs, cache, lines } = setup(fake, { infos: true, firstPricesCap: true })
  // Another recap already paid for the first price of $PENGU.
  await cache.setMany([['firstprice:pudgy-penguins', { at: Math.floor(FIRST_PRICES['pudgy-penguins'] / 1000) }]], DAY * 1000)
  let charts = 0
  const fetchOne = fake.coingecko.get.bind(fake.coingecko)
  fake.coingecko.get = (path, counter) => {
    if (path.includes('/market_chart')) charts++
    return fetchOne(path, counter)
  }
  const started = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  const job = (await jobs.get(started.id))!
  assert.equal(job.status, 'ready')
  assert.deepEqual(job.story?.age, {
    year: 2024,
    tokens: 3,
    oldest: { symbol: 'WIF', year: 2023, image: null },
    youngest: { symbol: 'PENGU', year: 2024, image: null },
  })
  // Left out on purpose, so the story is whole and is not made again.
  assert.equal(job.story?.partial, undefined)
  assert.equal(charts, 0)
  assert.ok(lines.some((line) => line.includes('first prices were left out at the ceiling of calls')))
})

test('at the ceiling of calls a coin whose first price is not in the cache is still left out', async () => {
  const tokens = ['jup', 'wif', 'pengu']
  const trades = Array.from({ length: 12 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)) + i, tx: `tx${i}`, from: 'usdc', to: tokens[i % 3] }))
  const { jobs } = setup(fakeCoingecko(trades), { infos: true, firstPricesCap: true })
  const started = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  const job = (await jobs.get(started.id))!
  assert.equal(job.status, 'ready')
  assert.equal(job.story?.age, null)
  assert.equal(job.story?.partial, undefined)
})

test('a story whose first prices failed is partial, and the next opening makes it again on the same job', async () => {
  const tokens = ['jup', 'wif', 'pengu']
  const trades = Array.from({ length: 12 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)) + i, tx: `tx${i}`, from: 'usdc', to: tokens[i % 3] }))
  // The one price chart answers 500 five times: the call fails after its retries.
  const fake = fakeCoingecko(trades, { chartFailures: 5 })
  const { jobs, store, lines } = setup(fake, { infos: true })
  let admits = 0
  const admit = store.admit.bind(store)
  store.admit = (...args) => {
    admits++
    return admit(...args)
  }
  const started = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  const partial = (await jobs.get(started.id))!
  assert.equal(partial.status, 'ready')
  assert.equal(partial.story?.partial, true)
  assert.equal(partial.story?.version, STORY_VERSION)
  // Without the first price $PENGU is left out (it fell back to its pool of May 2026: the bug of
  // 13 Dec, and of the example wallet's $PEPE, UI check L7).
  assert.equal(partial.story?.age, null)
  assert.ok(lines.some((line) => line.includes('first prices were not loaded')))
  assert.ok(lines.some((line) => line.includes('recap ready partial:')))

  const before = fake.state.requests
  const again = await jobs.start(WALLET, [WALLET], 'UTC')
  assert.equal(again.id, started.id, 'the same job, not a new recap')
  assert.equal(again.status, 'queued')
  await jobs.idle()
  const whole = (await jobs.get(started.id))!
  assert.equal(whole.status, 'ready')
  assert.equal(whole.story?.partial, undefined)
  assert.deepEqual(whole.story?.age, {
    year: 2024,
    tokens: 3,
    oldest: { symbol: 'WIF', year: 2023, image: null },
    youngest: { symbol: 'PENGU', year: 2024, image: null },
  })
  // The wallet, the token facts, the token infos and the charts come from the cache: only the
  // price chart that failed is asked for again.
  assert.equal(fake.state.requests - before, 1)
  // The stops for credits were asked once, for the first recap only, and the second build is
  // not counted as one more recap of the day.
  assert.equal(admits, 1)
  assert.equal((await store.addUsage(ZERO)).recaps, 1)

  // A whole story is given as it is.
  const third = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  assert.equal(third.status, 'ready')
  assert.equal(fake.state.requests - before, 1)
})

test('a reopened story that fails again stays as it was, and is tried again next time', async () => {
  const tokens = ['jup', 'wif', 'pengu']
  const trades = Array.from({ length: 12 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)) + i, tx: `tx${i}`, from: 'usdc', to: tokens[i % 3] }))
  const fake = fakeCoingecko(trades, { chartFailures: 10 })
  const { jobs } = setup(fake, { infos: true })
  const started = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  const still = (await jobs.get(started.id))!
  assert.equal(still.status, 'ready')
  assert.equal(still.story?.partial, true)
  await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  assert.equal((await jobs.get(started.id))!.story?.age?.youngest.year, 2024)
})

test('a story that stays partial is made again three times at most, then given as it is', async () => {
  const tokens = ['jup', 'wif', 'pengu']
  const trades = Array.from({ length: 12 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)) + i, tx: `tx${i}`, from: 'usdc', to: tokens[i % 3] }))
  // The price chart of $PENGU fails for good.
  const fake = fakeCoingecko(trades, { chartFailures: 1_000 })
  const { jobs } = setup(fake, { infos: true })
  const started = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  assert.equal((await jobs.get(started.id))!.story?.partialTries, undefined)
  // Openings 2 to 4 make the story again, each pays the failing chart (one call, five tries).
  for (let tries = 1; tries <= MAX_PARTIAL_TRIES; tries++) {
    const before = fake.state.requests
    const again = await jobs.start(WALLET, [WALLET], 'UTC')
    assert.equal(again.status, 'queued')
    await jobs.idle()
    const job = (await jobs.get(started.id))!
    assert.equal(job.status, 'ready')
    assert.equal(job.story?.partial, true)
    assert.equal(job.story?.partialTries, tries)
    assert.equal(fake.state.requests - before, 5)
  }
  // The next opening gives the story as it is: no wait, no call.
  const before = fake.state.requests
  const last = await jobs.start(WALLET, [WALLET], 'UTC')
  assert.equal(last.status, 'ready')
  assert.equal(last.story?.partialTries, MAX_PARTIAL_TRIES)
  await jobs.idle()
  assert.equal(fake.state.requests, before)
})

test('a new try that fails outright counts as a try too', async () => {
  const tokens = ['jup', 'wif', 'pengu']
  const trades = Array.from({ length: 12 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)) + i, tx: `tx${i}`, from: 'usdc', to: tokens[i % 3] }))
  const fake = fakeCoingecko(trades, { chartFailures: 5 })
  const { jobs, store, cache } = setup(fake, { infos: true })
  const started = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  // The kept wallet is gone and Coingecko is busy: the new try cannot read the wallet and fails.
  await cache.setMany([[`wallet:2026:${WALLET}`, null]], HOURS_24)
  fake.state.down = true
  await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  const job = (await store.get(started.id))!
  assert.equal(job.status, 'ready')
  assert.equal(job.story?.partial, true)
  assert.equal(job.story?.partialTries, 1)
})

test('two openings at once reopen a partial story once', async () => {
  const tokens = ['jup', 'wif', 'pengu']
  const trades = Array.from({ length: 12 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)) + i, tx: `tx${i}`, from: 'usdc', to: tokens[i % 3] }))
  const fake = fakeCoingecko(trades, { chartFailures: 5 })
  const { jobs } = setup(fake, { infos: true })
  const started = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  const before = fake.state.requests
  const [a, b] = await Promise.all([jobs.start(WALLET, [WALLET], 'UTC'), jobs.start(WALLET, [WALLET], 'UTC')])
  assert.deepEqual([a.id, b.id], [started.id, started.id])
  await jobs.idle()
  assert.equal(fake.state.requests - before, 1)
  assert.equal((await jobs.get(started.id))!.story?.partial, undefined)
})

test('a part left out at the ceiling of calls is on purpose: the story is whole, not partial', async () => {
  const tokens = ['jup', 'wif', 'pengu']
  const trades = Array.from({ length: 12 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)) + i, tx: `tx${i}`, from: 'usdc', to: tokens[i % 3] }))
  const fake = fakeCoingecko(trades)
  const { jobs, store, lines } = setup(fake, { infos: true })
  // Room for the wallet and its token facts, none for the token infos and the price chart.
  const room = yearWindows(2026, NOW).length + QUIET_CHECK + TOKEN_CALLS
  const key = `${WALLET}|UTC`
  await store.create({ id: 'tight', owner: WALLET, key, wallets: [WALLET], timeZone: 'UTC', status: 'queued', createdAt: NOW, touchedAt: 0, claims: 0, done: 0, calls: JOB_MAX_CALLS - room, rows: 0 })
  await jobs.get('tight')
  await jobs.idle()
  const job = (await store.get('tight'))!
  assert.equal(job.status, 'ready')
  assert.equal(job.story?.partial, undefined)
  assert.equal(job.story?.dna, null)
  assert.ok(lines.some((line) => line.includes('left out at the ceiling of calls')))
  assert.equal(lines.some((line) => line.includes('not loaded')), false)
  // It is given as it is: no new call.
  const before = fake.state.requests
  const again = await jobs.start(WALLET, [WALLET], 'UTC')
  assert.equal(again.id, 'tight')
  await jobs.idle()
  assert.equal(fake.state.requests, before)
})

test('one recap stops at 1,000 calls: a wallet that cannot be read within them fails the recap, it is not told from a part of the year', async () => {
  assert.equal(JOB_MAX_CALLS, 1_000)
  const fake = fakeCoingecko(twelve)
  const { jobs, store } = setup(fake)
  await store.create({ id: 'nearly', owner: WALLET, key: `${WALLET}|UTC`, wallets: [WALLET], timeZone: 'UTC', status: 'queued', createdAt: NOW, touchedAt: 0, claims: 0, done: 0, calls: JOB_MAX_CALLS - 3, rows: 0 })
  await jobs.get('nearly')
  await jobs.idle()
  const job = (await store.get('nearly'))!
  assert.equal(job.status, 'failed')
  assert.equal(job.story, undefined)
  assert.ok(job.calls <= JOB_MAX_CALLS, String(job.calls))
})

// The day's calls of one signed in wallet (Foxy, 13 Dec).
const PARTIAL_TRADES = Array.from({ length: 12 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)) + i, tx: `tx${i}`, from: 'usdc', to: ['jup', 'wif', 'pengu'][i % 3] }))

test("a wallet's calls of the day add up over its recaps, and past 1,000 a new recap is refused as daily", async () => {
  assert.equal(OWNER_MAX_DAY_CALLS, 1_000)
  const fake = fakeCoingecko(twelve)
  const { jobs, store } = setup(fake)
  const first = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  const spent = (await store.get(first.id))!.calls
  assert.ok(spent > 0)
  assert.equal(await store.ownerCalls(WALLET, 0), spent)
  await store.ownerCalls(WALLET, OWNER_MAX_DAY_CALLS - spent)
  const before = fake.state.requests
  await assert.rejects(jobs.start(WALLET, [WALLET], 'Europe/Prague'), refusal('daily'))
  assert.equal(fake.state.requests, before)
  // The stored recap is still given, with no call.
  const again = await jobs.start(WALLET, [WALLET], 'UTC')
  assert.equal(again.id, first.id)
  assert.equal(again.status, 'ready')
  // Another wallet is not touched by it.
  await jobs.start(`other${'1'.repeat(39)}`, [`other${'1'.repeat(39)}`], 'UTC')
})

test("the wallet's budget is for one UTC day: the next day it is whole again", async () => {
  let clock = Date.UTC(2026, 11, 9, 23)
  const { jobs, store } = setup(fakeCoingecko(twelve, { now: () => clock }), { clock: () => clock })
  await store.ownerCalls(WALLET, OWNER_MAX_DAY_CALLS)
  await assert.rejects(jobs.start(WALLET, [WALLET], 'UTC'), refusal('daily'))
  clock = MIDNIGHT + 1_000
  assert.equal(await store.ownerCalls(WALLET, 0), 0)
  const job = await jobs.start(WALLET, [WALLET], 'UTC')
  assert.equal(job.status, 'queued')
})

test('a recap never takes more than is left of its wallet\'s day: it fails rather than go past it', async () => {
  const fake = fakeCoingecko(twelve)
  const { jobs, store } = setup(fake)
  await store.ownerCalls(WALLET, OWNER_MAX_DAY_CALLS - 5)
  const job = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  const done = (await store.get(job.id))!
  assert.equal(done.status, 'failed')
  assert.ok(done.calls <= 5, String(done.calls))
  assert.equal(await store.ownerCalls(WALLET, 0), OWNER_MAX_DAY_CALLS - 5 + done.calls)
})

test("remaking a partial story counts for the wallet's day, and with the day used up the story is given as it is", async () => {
  const fake = fakeCoingecko(PARTIAL_TRADES, { chartFailures: 1_000 })
  const { jobs, store } = setup(fake, { infos: true })
  const started = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  const first = await store.ownerCalls(WALLET, 0)
  await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  assert.ok((await store.ownerCalls(WALLET, 0)) > first, 'the remake was counted')
  await store.ownerCalls(WALLET, OWNER_MAX_DAY_CALLS)
  const before = fake.state.requests
  const given = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  assert.equal(given.id, started.id)
  assert.equal(given.status, 'ready')
  assert.equal(given.story?.partial, true)
  assert.equal(fake.state.requests, before)
})

test("when the wallet's count cannot be read, reserved or written, a recap that runs is not stopped by it", async () => {
  const { jobs, store, lines } = setup(fakeCoingecko(twelve))
  // The check before the start answers; every later reservation, read and write fails.
  let asked = 0
  const ownerCalls = store.ownerCalls.bind(store)
  store.ownerCalls = async (owner, add) => {
    if (asked++ === 0) return ownerCalls(owner, add)
    throw new Error('database down')
  }
  store.ownerReserve = async () => Promise.reject(new Error('database down'))
  const job = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  assert.equal((await store.get(job.id))!.status, 'ready')
  assert.ok(lines.includes('owner calls were not reserved'))
  assert.ok(lines.includes('owner calls were not saved'))
})

// Five recaps of one wallet at once (Foxy, 13 Dec): before, each saw nothing spent and the five
// could make 5,000 calls together.
const ZONES = ['UTC', 'Europe/Prague', 'Asia/Tokyo', 'America/New_York', 'Australia/Sydney']

test('five recaps of one wallet started at once never go past its day together', async () => {
  const fake = fakeCoingecko([], { endless: true })
  const { jobs, store } = setup(fake)
  await store.ownerCalls(WALLET, OWNER_MAX_DAY_CALLS - 100)
  const started = await Promise.all(ZONES.map((zone) => jobs.start(WALLET, [WALLET], zone)))
  await jobs.idle()
  const done = await Promise.all(started.map(async (job) => (await store.get(job.id))!))
  const used = done.reduce((sum, job) => sum + job.calls, 0)
  assert.ok(used > 0 && used <= 100, String(used))
  assert.equal(fake.state.requests, used)
  assert.equal(await store.ownerCalls(WALLET, 0), OWNER_MAX_DAY_CALLS - 100 + used)
})

test('five ordinary recaps of one wallet at once all finish, and what they did not use is given back', async () => {
  const fake = fakeCoingecko(twelve)
  const { jobs, store } = setup(fake)
  const started = await Promise.all(ZONES.map((zone) => jobs.start(WALLET, [WALLET], zone)))
  await jobs.idle()
  const done = await Promise.all(started.map(async (job) => (await store.get(job.id))!))
  assert.deepEqual(done.map((job) => job.status), ZONES.map(() => 'ready'))
  assert.equal(await store.ownerCalls(WALLET, 0), done.reduce((sum, job) => sum + job.calls, 0))
})

test('the route refuses a wallet past its day of calls with 429 daily, the reason apps up to v3 know', async () => {
  const { jobs, store } = setup(fakeCoingecko([]))
  await store.ownerCalls(WALLET, OWNER_MAX_DAY_CALLS)
  const app = createApp({ auth: { readSession: () => WALLET } as unknown as Auth, jobs })
  const response = await app.request('/recap', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wallets: [WALLET], timeZone: 'UTC' }) })
  assert.equal(response.status, 429)
  assert.deepEqual(await response.json(), { error: 'no new recap right now', reason: 'daily' })
})

// The stops for Coingecko credits (build notes section 20).
const ZERO = { recaps: 0, botHits: 0, calls: 0, ms: 0 }
const refusal = (reason: string) => (error: unknown) => error instanceof RecapRefused && error.reason === reason
const HOURS_24 = 24 * 60 * 60 * 1000

test('one wallet starts five new recaps a day, a stored one is always given', async () => {
  let clock = NOW
  const { jobs, lines } = setup(fakeCoingecko([]), { clock: () => clock })
  const first = await jobs.start(WALLET, [WALLET], 'UTC')
  for (const added of ['a1', 'a2', 'a3', 'a4']) await jobs.start(WALLET, [WALLET, added], 'UTC')
  await assert.rejects(jobs.start(WALLET, [WALLET, 'a5'], 'UTC'), refusal('daily'))
  assert.equal((await jobs.start(WALLET, [WALLET], 'UTC')).id, first.id, 'the recap that is there costs nothing and is given')
  await jobs.start(OTHER, [OTHER], 'UTC')
  assert.ok(lines.includes('recap refused: daily'), 'the log line carries the reason only')
  clock += HOURS_24
  await jobs.start(WALLET, [WALLET, 'a5'], 'UTC')
  await jobs.idle()
})

test('one wallet adds ten different wallets for good, the signed in wallet is not one of them', async () => {
  let clock = NOW
  const { jobs } = setup(fakeCoingecko([]), { clock: () => clock })
  const added = Array.from({ length: 11 }, (_, i) => `added${i}`)
  await jobs.start(WALLET, [WALLET, ...added.slice(0, 9)], 'UTC')
  await jobs.start(WALLET, [WALLET, added[9]], 'UTC')
  await assert.rejects(jobs.start(WALLET, [WALLET, added[10]], 'UTC'), refusal('wallets'))
  clock += 30 * HOURS_24
  await assert.rejects(jobs.start(WALLET, [added[10]], 'UTC'), refusal('wallets'), 'days later too, and without the signed in wallet in the set')
  await jobs.start(WALLET, [WALLET, added[3], added[7]], 'UTC')
  await jobs.start(OTHER, [OTHER, added[10]], 'UTC')
  await jobs.idle()
})

test('the example wallet is not an added wallet: one wallet without a Seeker token still adds its own (UI check T2)', async () => {
  const { jobs } = setup(fakeCoingecko([]))
  const one = { addedWallets: 1, seeker: false }
  await jobs.start(WALLET, [WALLET, EXAMPLE_WALLET], 'UTC', one)
  await jobs.start(WALLET, [WALLET, EXAMPLE_WALLET, 'mine'], 'UTC', one)
  await assert.rejects(jobs.start(WALLET, [WALLET, EXAMPLE_WALLET, 'mine', 'second'], 'UTC', one), refusal('wallets'), 'a second own wallet is still one too many')
  await jobs.idle()
})

test('a wallet added under the old rule keeps working when none may be added any more (15 Dec)', async () => {
  const { jobs } = setup(fakeCoingecko([]))
  await jobs.start(WALLET, [WALLET, 'before'], 'UTC', { addedWallets: 1, seeker: false })
  const none = { addedWallets: 0, seeker: false }
  await jobs.start(WALLET, [WALLET, 'before'], 'Europe/Prague', none)
  await assert.rejects(jobs.start(WALLET, [WALLET, 'new'], 'UTC', none), refusal('wallets'))
  await jobs.idle()
})

test('GET /example: the recap of the example wallet without a sign in, one job for everyone', async () => {
  const fake = fakeCoingecko(twelve.map((trade) => ({ ...trade, wallet: EXAMPLE_WALLET })))
  const { jobs } = setup(fake)
  const market = { solYear: async () => ({ year: 2026, points: [1, 2], highMonth: 0, lowMonth: 1 }) } as unknown as Market
  const app = createApp({ auth: { readSession: () => null } as unknown as Auth, jobs, market })
  const first = await app.request('/example')
  assert.equal(first.status, 200)
  assert.equal(first.headers.get('cache-control'), null, 'an answer that is not final is not kept by the host')
  const { jobId } = await first.json()
  await jobs.idle()
  const calls = fake.state.requests
  const response = await app.request('/example')
  const ready = await response.json()
  assert.equal(ready.status, 'ready')
  assert.equal(ready.jobId, jobId)
  assert.ok(ready.story)
  assert.deepEqual(ready.sol.points, [1, 2])
  assert.match(response.headers.get('cache-control') ?? '', /s-maxage=300/)
  assert.equal(fake.state.requests, calls, 'asking again costs no call')
  // The job itself stays closed without a session.
  assert.equal((await app.request(`/recap/${jobId}`)).status, 401)
})

test('GET /example: a stop is "busy", and the $SOL line that fails does not take the story with it', async () => {
  const stopped = setup(fakeCoingecko([]))
  await stopped.store.addUsage({ ...ZERO, calls: MONTH_MAX_CALLS })
  const auth = { readSession: () => null } as unknown as Auth
  const refused = await createApp({ auth, jobs: stopped.jobs }).request('/example')
  assert.equal(refused.status, 429)
  assert.equal((await refused.json()).reason, 'busy')
  const { jobs } = setup(fakeCoingecko(twelve.map((trade) => ({ ...trade, wallet: EXAMPLE_WALLET }))))
  const market = { solYear: async () => Promise.reject(new Error('down')) } as unknown as Market
  const app = createApp({ auth, jobs, market })
  await app.request('/example')
  await jobs.idle()
  const ready = await (await app.request('/example')).json()
  assert.equal(ready.status, 'ready')
  assert.equal('sol' in ready, false)
})

test('a refused recap leaves no mark: the wallets it named are not counted', async () => {
  const { jobs, store } = setup(fakeCoingecko([]))
  await store.addUsage({ ...ZERO, calls: MONTH_MAX_CALLS })
  const many = Array.from({ length: 10 }, (_, i) => `first${i}`)
  await assert.rejects(jobs.start(WALLET, [WALLET, ...many], 'UTC'), refusal('busy'))
  const job = { id: 'x', owner: WALLET, key: 'k', wallets: [WALLET], timeZone: 'UTC', status: 'queued' as const, createdAt: NOW, touchedAt: 0, claims: 0, done: 0, calls: 0, rows: 0 }
  assert.equal(await store.admit(job, Array.from({ length: 10 }, (_, i) => `mark${i}`), { maxMarks: 10, maxDayJobs: 5, maxDayCalls: Infinity, maxMonthCalls: Infinity }), 'ok')
})

test('wallets without a Seeker Genesis Token use only a share of the calls; a Seeker owner gets the rest', async () => {
  const { jobs, store } = setup(fakeCoingecko([]))
  await store.addUsage({ ...ZERO, calls: Math.floor(DAY_MAX_CALLS * NO_SEEKER_SHARE) })
  // Past the share of the day: a wallet without the token waits for the next day.
  assert.equal((await jobs.start(WALLET, [WALLET], 'UTC', { seeker: false })).status, 'waiting')
  // A Seeker owner still starts at once.
  assert.equal((await jobs.start(OTHER, [OTHER], 'UTC', { seeker: true })).status, 'queued')
  await jobs.idle()

  const month = setup(fakeCoingecko([]))
  await month.store.addUsage({ ...ZERO, calls: Math.floor(MONTH_MAX_CALLS * NO_SEEKER_SHARE) })
  await assert.rejects(month.jobs.start(WALLET, [WALLET], 'UTC', { seeker: false }), refusal('busy'))
  // A Seeker owner is not refused (the calls of this test all fall on today, so it waits).
  await month.jobs.start(OTHER, [OTHER], 'UTC', { seeker: true })
  await month.jobs.idle()
})

test('a recap whose wallets were all read before is not held by the stops for calls', async () => {
  const fake = fakeCoingecko(twelve)
  const { jobs, store } = setup(fake)
  // The wallet is read once and kept.
  await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  const read = fake.state.requests
  // The day's and the month's calls are used up, and the owner has no Seeker.
  await store.addUsage({ ...ZERO, calls: MONTH_MAX_CALLS })
  const again = await jobs.start(WALLET, [WALLET], 'Europe/Prague', { seeker: false })
  assert.equal(again.status, 'queued')
  await jobs.idle()
  assert.equal((await jobs.get(again.id))!.status, 'ready')
  assert.equal(fake.state.requests, read, 'the wallet was not read again')
  // A set with a wallet that was never read is held as before.
  await assert.rejects(jobs.start(WALLET, [WALLET, OTHER], 'UTC', { seeker: false }), refusal('busy'))
})

test('many requests of one wallet at the same moment start five recaps at most', async () => {
  const { jobs } = setup(fakeCoingecko([]))
  // Thirty different recaps (one time zone each) asked for in the same moment.
  const tries = await Promise.allSettled(Array.from({ length: 30 }, (_, i) => jobs.start(WALLET, [WALLET], `zone${i}`)))
  const started = tries.filter((result) => result.status === 'fulfilled').map((result) => (result as PromiseFulfilledResult<{ id: string }>).value.id)
  assert.equal(new Set(started).size, 5)
  assert.equal(tries.filter((result) => result.status === 'rejected').length, 25)
  await jobs.idle()
})

// Waiting recaps (Foxy, 13 Dec): past the day's stop a recap waits for 00:00 UTC, then they start in
// the order they were asked for, also when every app is closed.
const MIDNIGHT = Date.UTC(2026, 11, 10)

test("past the day's stop a recap is not refused: it waits for 00:00 UTC with its place, and makes no call", async () => {
  let clock = Date.UTC(2026, 11, 9, 18)
  const fake = fakeCoingecko(twelve)
  const { jobs, store, lines } = setup(fake, { clock: () => clock })
  await store.addUsage({ ...ZERO, calls: DAY_MAX_CALLS })
  const first = await jobs.start(WALLET, [WALLET], 'UTC')
  clock += 1
  const second = await jobs.start(OTHER, [OTHER], 'UTC')
  await jobs.idle()
  assert.equal(fake.state.requests, 0)
  for (const job of [first, second]) {
    assert.equal(job.status, 'waiting')
    assert.equal(job.runDay, '2026-12-10')
  }
  const [a, b] = [await jobs.waiting(first), await jobs.waiting(second)]
  assert.deepEqual([a.position, b.position], [1, 2])
  assert.equal(a.resetAt, MIDNIGHT)
  assert.equal(a.nextPollMs, 60_000, 'six hours before the reset: once a minute')
  assert.ok(lines.includes('recap waits for the next day'))
  // Asking again for the same wallets gives the same waiting recap, no new one.
  assert.equal((await jobs.start(WALLET, [WALLET], 'UTC')).id, first.id)
})

test('just before 00:00 UTC the phones are told to ask right after it, spread over 20 s', async () => {
  const { jobs, store } = setup(fakeCoingecko([]), { clock: () => MIDNIGHT - 30_000 })
  await store.addUsage({ ...ZERO, calls: DAY_MAX_CALLS })
  const job = await jobs.start(WALLET, [WALLET], 'UTC')
  const { nextPollMs } = await jobs.waiting(job)
  assert.ok(nextPollMs > 30_000 && nextPollMs <= 30_000 + 21_000, String(nextPollMs))
})

test('past 00:00 UTC a waiting phone asks every 5 s for 10 minutes, then once a minute', async () => {
  let clock = MIDNIGHT - 30_000
  const { jobs, store } = setup(fakeCoingecko([]), { clock: () => clock })
  await store.addUsage({ ...ZERO, calls: DAY_MAX_CALLS })
  const job = await jobs.start(WALLET, [WALLET], 'UTC')
  clock = MIDNIGHT + 1_000
  assert.equal((await jobs.waiting(job)).nextPollMs, 5_000)
  clock = MIDNIGHT + 10 * 60_000 - 1
  assert.equal((await jobs.waiting(job)).nextPollMs, 5_000)
  // Still waiting this late: the month's stop holds it.
  clock = MIDNIGHT + 10 * 60_000
  assert.equal((await jobs.waiting(job)).nextPollMs, 60_000)
})

test('after 00:00 UTC the waiting recaps start in the order they were asked for and finish with every app closed', async () => {
  let clock = Date.UTC(2026, 11, 9, 18)
  const wallets = ['w1', 'w2', 'w3', 'w4'].map((wallet) => `${wallet}${'1'.repeat(40)}`)
  const trades = wallets.flatMap((wallet) => twelve.map((trade) => ({ ...trade, wallet })))
  const fake = fakeCoingecko(trades, { now: () => clock })
  const { jobs, store } = setup(fake, { clock: () => clock })
  await store.addUsage({ ...ZERO, calls: DAY_MAX_CALLS })
  const waiting = []
  for (const wallet of wallets) {
    waiting.push(await jobs.start(wallet, [wallet], 'UTC'))
    clock += 1_000
  }
  const order: string[] = []
  const unwait = store.unwait.bind(store)
  store.unwait = async () => {
    const job = await unwait()
    if (job) order.push(job.id)
    return job
  }
  // Before the reset nothing starts.
  assert.equal(await jobs.drain({ lanes: 1 }), 'empty')
  assert.deepEqual(order, [])
  clock = MIDNIGHT + 60_000
  // The scheduler's go, nobody asks for any of them.
  assert.equal(await jobs.drain({ lanes: 1 }), 'empty')
  assert.deepEqual(order, waiting.map((job) => job.id))
  for (const job of waiting) assert.equal((await store.get(job.id))!.status, 'ready')
})

test('a recap that waited and stopped half way is carried on by the next go, with nobody asking', async () => {
  let clock = Date.UTC(2026, 11, 9, 18)
  const trades = [...twelve, ...twelve.map((trade) => ({ ...trade, wallet: OTHER, tx: `o${trade.tx}` }))]
  const fake = fakeCoingecko(trades, { now: () => clock })
  // Every look at the clock moves it on, so a worker is out of time after its first wallet.
  const { jobs, store } = setup(fake, { clock: () => (clock += 5), workBudgetMs: 1 })
  await store.addUsage({ ...ZERO, calls: DAY_MAX_CALLS })
  const job = await jobs.start(WALLET, [WALLET, OTHER], 'UTC')
  clock = MIDNIGHT + 60_000
  assert.equal(await jobs.drain({ lanes: 1 }), 'empty')
  const done = (await store.get(job.id))!
  assert.equal(done.status, 'ready')
  assert.equal(done.claims, 2, 'two workers, one wallet each')
})

test('a phone that asks for its waiting recap after 00:00 UTC starts it without the scheduler', async () => {
  let clock = Date.UTC(2026, 11, 9, 18)
  const { jobs, store } = setup(fakeCoingecko(twelve, { now: () => clock }), { clock: () => clock })
  await store.addUsage({ ...ZERO, calls: DAY_MAX_CALLS })
  const job = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.get(job.id)
  await jobs.idle()
  assert.equal((await store.get(job.id))!.status, 'waiting', 'not before the reset')
  clock = MIDNIGHT + 5_000
  await jobs.get(job.id)
  await jobs.idle()
  assert.equal((await store.get(job.id))!.status, 'ready')
})

test("two people at once at the edge of the day's stop: under it both start, at it both wait, one after the other", async () => {
  const under = setup(fakeCoingecko(twelve))
  await under.store.addUsage({ ...ZERO, calls: DAY_MAX_CALLS - 1 })
  const started = await Promise.all([under.jobs.start(WALLET, [WALLET], 'UTC'), under.jobs.start(OTHER, [OTHER], 'UTC')])
  assert.deepEqual(started.map((job) => job.status), ['queued', 'queued'])
  await under.jobs.idle()

  const at = setup(fakeCoingecko(twelve))
  await at.store.addUsage({ ...ZERO, calls: DAY_MAX_CALLS })
  const waiting = await Promise.all([at.jobs.start(WALLET, [WALLET], 'UTC'), at.jobs.start(OTHER, [OTHER], 'UTC')])
  assert.deepEqual(waiting.map((job) => job.status), ['waiting', 'waiting'])
  const places = await Promise.all(waiting.map(async (job) => (await at.jobs.waiting(job)).position))
  assert.deepEqual([...places].sort(), [1, 2], 'two places, never the same one')
})

test('a waiting recap counts for the day it runs on, not for the day it was asked', async () => {
  let clock = Date.UTC(2026, 11, 9, 18)
  const { jobs, store } = setup(fakeCoingecko([]), { clock: () => clock })
  const zones = ['UTC', 'Europe/Prague', 'Europe/London', 'Asia/Tokyo', 'America/New_York', 'Europe/Paris', 'Europe/Berlin', 'Asia/Dubai', 'Africa/Cairo', 'Asia/Kolkata', 'Asia/Seoul']
  for (const zone of zones.slice(0, 5)) await jobs.start(WALLET, [WALLET], zone)
  await jobs.idle()
  await assert.rejects(jobs.start(WALLET, [WALLET], zones[5]), refusal('daily'), 'five today')
  await store.addUsage({ ...ZERO, calls: DAY_MAX_CALLS })
  // Tomorrow is a new day of the wallet: five more may wait for it, not six. (A wallet that was
  // never read: one that was would not wait.)
  for (const zone of zones.slice(5, 10)) assert.equal((await jobs.start(WALLET, [OTHER], zone)).status, 'waiting')
  await assert.rejects(jobs.start(WALLET, [OTHER], zones[10]), refusal('daily'), 'five wait for tomorrow')
  clock = MIDNIGHT + 60_000
  await assert.rejects(jobs.start(WALLET, [OTHER], zones[10]), refusal('daily'), 'tomorrow came: the five that waited are its five')
})

test("the month's stop: no new recap and no waiting one starts, a stored recap is still given", async () => {
  let clock = Date.UTC(2026, 11, 9, 18)
  const fake = fakeCoingecko(twelve, { now: () => clock })
  const { jobs, store, lines } = setup(fake, { clock: () => clock })
  const kept = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  await store.addUsage({ ...ZERO, calls: DAY_MAX_CALLS })
  const waiting = await jobs.start(OTHER, [OTHER], 'UTC')
  await store.addUsage({ ...ZERO, calls: MONTH_MAX_CALLS - DAY_MAX_CALLS })
  const before = fake.state.requests
  await assert.rejects(jobs.start(OTHER, [OTHER, WALLET], 'UTC'), refusal('busy'))
  assert.equal((await jobs.start(WALLET, [WALLET], 'UTC')).id, kept.id, 'a stored recap is still given')
  clock = MIDNIGHT + 60_000
  assert.equal(await jobs.drain(), 'month')
  assert.equal((await store.get(waiting.id))!.status, 'waiting')
  assert.equal(fake.state.requests, before, 'no call')
  assert.ok(lines.includes('waiting recaps held: the month stop holds'))
})

test('a go of waiting recaps that runs out of time asks for the next go once, and finishes what it started', async () => {
  let clock = Date.UTC(2026, 11, 9, 18)
  const wallets = ['w1', 'w2', 'w3'].map((wallet) => `${wallet}${'1'.repeat(40)}`)
  const fake = fakeCoingecko(wallets.flatMap((wallet) => twelve.map((trade) => ({ ...trade, wallet }))), { now: () => clock })
  const { jobs, store } = setup(fake, { clock: () => clock })
  await store.addUsage({ ...ZERO, calls: DAY_MAX_CALLS })
  const waiting = []
  for (const wallet of wallets) {
    waiting.push(await jobs.start(wallet, [wallet], 'UTC'))
    clock += 1_000
  }
  clock = MIDNIGHT + 60_000
  let asked = 0
  // Every recap takes 50 s of the go's 80 s: the go starts two in one lane, then stops.
  const work = store.unwait.bind(store)
  store.unwait = async () => {
    clock += 50_000
    return work()
  }
  assert.equal(await jobs.drain({ lanes: 1, more: async () => asked++ }), 'more')
  assert.equal(asked, 1)
  const statuses = await Promise.all(waiting.map(async (job) => (await store.get(job.id))!.status))
  assert.deepEqual(statuses, ['ready', 'ready', 'waiting'])
  assert.equal(await jobs.drain({ lanes: 1, more: async () => asked++ }), 'empty')
  assert.equal((await store.get(waiting[2].id))!.status, 'ready')
  assert.equal(asked, 1)
})

test('a recap makes no call past its ceiling, and fails rather than tell a part of the year', async () => {
  const fake = fakeCoingecko(Array.from({ length: 12 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)), tx: `t${i}` })))
  const { jobs, store, lines } = setup(fake)
  await store.create({ id: 'full', owner: WALLET, key: 'k', wallets: [WALLET], timeZone: 'UTC', status: 'queued', createdAt: NOW, touchedAt: 0, claims: 0, done: 0, calls: JOB_MAX_CALLS, rows: 0 })
  await jobs.get('full')
  await jobs.idle()
  assert.equal((await store.get('full'))!.status, 'failed')
  assert.equal(fake.state.requests, 0)
  assert.ok(lines.some((line) => line.includes('ceiling')))

  const counter = { calls: 2, max: 2 }
  await assert.rejects(fake.coingecko.get('/global/fear_and_greed_chart', counter), CallCapError)
  assert.equal(fake.state.requests, 0)
  assert.equal(counter.calls, 2)
})

test('calls of a recap that ran out of time count for the day at once', async () => {
  const trades = [WALLET, OTHER].flatMap((wallet) => Array.from({ length: 6 }, (_, i) => ({ wallet, time: jan(1 + (i % 3)), tx: `${wallet}${i}` })))
  let clock = NOW - 10 * 60_000
  const fake = fakeCoingecko(trades)
  const { jobs, store } = setup(fake, { workBudgetMs: 1, clock: () => (clock += 5) })
  const started = await jobs.start(WALLET, [WALLET, OTHER], 'UTC')
  await jobs.idle()
  assert.equal((await store.get(started.id))!.status, 'running')
  assert.equal((await store.addUsage(ZERO)).calls, fake.state.requests)
  await jobs.get(started.id)
  await jobs.idle()
  assert.equal((await store.get(started.id))!.status, 'not_enough_data')
  assert.equal((await store.addUsage(ZERO)).calls, fake.state.requests, 'and nothing is counted twice')
})

test('a time zone has one spelling', () => {
  assert.equal(canonicalTimeZone('europe/prague'), 'Europe/Prague')
  assert.equal(canonicalTimeZone('Europe/Prague'), 'Europe/Prague')
  assert.equal(canonicalTimeZone('Mars/Base'), null)
  assert.equal(canonicalTimeZone(7), null)
})

test('the route answers 429 with the reason, and never starts the recap', async () => {
  const { jobs, store } = setup(fakeCoingecko([]))
  await store.addUsage({ ...ZERO, calls: MONTH_MAX_CALLS })
  const app = createApp({ auth: { readSession: () => WALLET } as unknown as Auth, jobs })
  const response = await app.request('/recap', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wallets: [WALLET], timeZone: 'UTC' }) })
  assert.equal(response.status, 429)
  assert.deepEqual(await response.json(), { error: 'no new recap right now', reason: 'busy' })
})

test('a waiting recap: an app up to v3 gets the refusal it knows, an app from v4 reads the waiting job', async () => {
  const { jobs, store } = setup(fakeCoingecko([]), { clock: () => Date.UTC(2026, 11, 9, 18) })
  await store.addUsage({ ...ZERO, calls: DAY_MAX_CALLS })
  const app = createApp({ auth: { readSession: () => WALLET } as unknown as Auth, jobs })
  const ask = () => app.request('/recap', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wallets: [WALLET], timeZone: 'UTC' }) })
  const response = await ask()
  assert.equal(response.status, 429)
  const body = await response.json()
  // v3 reads only the status and the reason, and has a line for "busy".
  assert.ok(['busy', 'daily', 'wallets'].includes(body.reason))
  assert.equal(body.reason, 'busy')
  assert.equal(typeof body.error, 'string')
  assert.equal(body.status, 'waiting')
  assert.equal(body.resetAt, MIDNIGHT)
  assert.equal(body.position, 1)
  assert.equal(body.nextPollMs, 60_000)
  const again = await (await ask()).json()
  assert.equal(again.jobId, body.jobId, 'asking again gives the same waiting recap')
  const read = await app.request(`/recap/${body.jobId}`)
  assert.equal(read.status, 200)
  const job = await read.json()
  assert.deepEqual(job, { jobId: body.jobId, status: 'waiting', wallets: 1, resetAt: MIDNIGHT, nextPollMs: 60_000, position: 1 })
})

test('/cron/drain is for the scheduler only, and starts the waiting recaps after the answer', async () => {
  let clock = Date.UTC(2026, 11, 9, 18)
  const { jobs, store } = setup(fakeCoingecko(twelve, { now: () => clock }), { clock: () => clock })
  await store.addUsage({ ...ZERO, calls: DAY_MAX_CALLS })
  const waiting = await jobs.start(WALLET, [WALLET], 'UTC')
  const asked: string[] = []
  const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
    asked.push(`${String(input)} ${(init?.headers as Record<string, string>)['x-drain-hop']}`)
    return new Response(null, { status: 202 })
  }) as typeof fetch
  const app = createApp({ auth: {} as Auth, jobs, cronSecret: 'secret', fetchFn })
  assert.equal((await app.request('/cron/drain')).status, 404)
  assert.equal((await app.request('/cron/drain', { headers: { authorization: 'Bearer wrong!' } })).status, 404)
  clock = MIDNIGHT + 60_000
  const response = await app.request('http://host.test/cron/drain', { headers: { authorization: 'Bearer secret' } })
  assert.equal(response.status, 202)
  await jobs.idle()
  assert.equal((await store.get(waiting.id))!.status, 'ready')
  assert.deepEqual(asked, [], 'nothing was left, no next go')
  const last = await app.request('http://host.test/cron/drain', { headers: { authorization: 'Bearer secret', 'x-drain-hop': String(MAX_DRAIN_HOPS) } })
  assert.deepEqual(await last.json(), { ok: true, hop: MAX_DRAIN_HOPS })
  await jobs.idle()
})

test('an unfinished job tells the phone when to ask again, a finished one does not', async () => {
  const { jobs, store } = setup(fakeCoingecko(twelve))
  const app = createApp({ auth: { readSession: () => WALLET } as unknown as Auth, jobs })
  const base = { owner: OTHER, key: 'k', wallets: [OTHER], timeZone: 'UTC', status: 'running' as const, touchedAt: NOW, claims: 1, done: 0, calls: 0, rows: 0 }
  for (let i = 0; i < 12; i++) await store.create({ ...base, id: `older${i}`, createdAt: NOW - 60_000 + i })
  const response = await app.request('/recap', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wallets: [WALLET], timeZone: 'UTC' }) })
  const started = await response.json()
  assert.equal(started.status, 'queued')
  assert.equal(started.ahead, 12)
  assert.equal(started.nextPollMs, 4_000)
  await jobs.idle()
  const done = await (await app.request(`/recap/${started.jobId}`)).json()
  assert.equal(done.status, 'ready')
  assert.equal('nextPollMs' in done, false)
})

test('a recap that failed after a few calls does not take a place of the day, an expensive one does', async () => {
  const { jobs, store } = setup(fakeCoingecko([]))
  const failedJob = (id: string, calls: number) => store.create({ id, owner: WALLET, key: id, wallets: [WALLET], timeZone: 'UTC', status: 'failed', createdAt: NOW, touchedAt: NOW, claims: 1, done: 0, calls, rows: 0 })
  for (let i = 0; i < 8; i++) await failedJob(`cheap${i}`, 60)
  await jobs.start(WALLET, [WALLET], 'UTC')
  for (let i = 0; i < 4; i++) await failedJob(`dear${i}`, JOB_MAX_CALLS)
  await assert.rejects(jobs.start(WALLET, [WALLET, 'more'], 'UTC'), refusal('daily'))
  await jobs.idle()
})

const twelve = Array.from({ length: 12 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)), tx: `tx${i}` }))

test('a finished recap is given again to the end of the year, and costs no call', async () => {
  let clock = NOW
  const fake = fakeCoingecko(twelve)
  const { jobs } = setup(fake, { clock: () => clock })
  const first = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  const calls = fake.state.requests
  clock = Date.UTC(2026, 11, 31, 23, 59)
  assert.equal((await jobs.start(WALLET, [WALLET], 'UTC')).id, first.id, 'three weeks later it is the same recap')
  await jobs.idle()
  assert.equal(fake.state.requests, calls)
  // After the year a recap is reused for 12 hours, as before.
  clock = Date.UTC(2027, 0, 1, 0, 1)
  assert.notEqual((await jobs.start(WALLET, [WALLET], 'UTC')).id, first.id)
  await jobs.idle()
})

test('a wallet is read once in the year: another set with it reads only the new wallet', async () => {
  const fake = fakeCoingecko(twelve)
  const { jobs, lines } = setup(fake)
  const alone = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  const walletCalls = () => fake.state.asked.filter((wallet) => wallet === WALLET).length
  const read = walletCalls()
  assert.equal(read, yearWindows(2026, NOW).length, 'the first recap reads every 30 day window of the wallet')
  const both = await jobs.start(WALLET, [WALLET, OTHER], 'UTC')
  await jobs.idle()
  assert.equal(walletCalls(), read, 'the wallet that was read is not read again')
  // The added wallet never traded: its newest window and its PnL say so, the older windows are not read.
  assert.equal(fake.state.asked.filter((wallet) => wallet === OTHER).length, 1, 'the added wallet is read')
  assert.deepEqual(fake.state.pnl, [WALLET, OTHER])
  const [one, two] = [(await jobs.get(alone.id))!, (await jobs.get(both.id))!]
  assert.equal(two.status, 'ready')
  assert.equal(two.rows, one.rows, 'the kept wallet brings its rows and its trades')
  assert.deepEqual(two.summary, one.summary)
  assert.ok(!lines.some((line) => line.includes(WALLET)), 'no log line carries an address')
})

test('a wallet that trades like a bot is not kept, and a cache that fails only costs the calls again', async () => {
  const bot = setup(fakeCoingecko([], { endless: true }))
  const refused = await bot.jobs.start(WALLET, [WALLET], 'UTC')
  await bot.jobs.idle()
  assert.equal((await bot.jobs.get(refused.id))!.status, 'bot')
  assert.equal((await bot.cache.getMany([`wallet:2026:${WALLET}`])).size, 0)

  const fake = fakeCoingecko(twelve)
  const broken = setup(fake)
  broken.cache.getMany = async (keys: string[]) => {
    if (keys.some((key) => key.startsWith('wallet:'))) throw new Error('down')
    return new Map()
  }
  const started = await broken.jobs.start(WALLET, [WALLET], 'UTC')
  await broken.jobs.idle()
  assert.equal((await broken.jobs.get(started.id))!.status, 'ready')
  assert.ok(broken.lines.includes('a kept wallet was not read'))
})


test('a job without enough data says when its wallets were read: the earliest of them', async () => {
  const few = Array.from({ length: 6 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 3)), tx: `a${i}` }))
  let clock = NOW
  const { jobs } = setup(fakeCoingecko(few, { now: () => clock }), { clock: () => clock })
  const alone = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  const first = (await jobs.get(alone.id))!
  assert.equal(first.status, 'not_enough_data')
  assert.equal(first.summary?.readAt, NOW)
  assert.equal(publicJob(first).readAt, NOW)
  // Two days later another wallet is added. The first one is not read again, so the trades of
  // both are counted for sure only up to the first reading.
  clock = NOW + 2 * DAY * 1000
  const both = await jobs.start(WALLET, [WALLET, OTHER], 'UTC')
  await jobs.idle()
  const second = (await jobs.get(both.id))!
  assert.equal(second.status, 'not_enough_data')
  assert.equal(second.createdAt, clock)
  assert.equal(second.summary?.readAt, NOW)
  assert.equal(publicJob(second).readAt, NOW)
})

test('a record from before the read time was kept: the wallets were read when the job was made', async () => {
  const fake = fakeCoingecko([])
  const { jobs, store, cache } = setup(fake)
  // A wallet kept before 14 Dec has no read time: the job's own time stands in.
  await cache.setMany([[`wallet:2026:${WALLET}`, { rows: 0, decisions: [] }]], 30 * DAY * 1000)
  const started = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  const job = (await jobs.get(started.id))!
  assert.equal(job.status, 'not_enough_data')
  assert.equal(fake.state.requests, 0, 'the kept wallet is not read again')
  assert.equal(job.summary?.readAt, job.createdAt)
  // A job stored before 14 Dec has no read time in its summary either.
  await store.update(job.id, { summary: { trades: 3, activeDays: 2 } })
  const old = (await store.get(job.id))!
  assert.equal(publicJob(old).readAt, old.createdAt)
  // Only the gate carries it.
  assert.equal('readAt' in publicJob({ ...old, status: 'ready' }), false)
})

// "Your Recap is ready" (build 9, push.ts). A fake FCM: no network.
const PHONE = 'fcmTokenOfThePhone_abc123:APA91bH-xyz_0123456789abcdefghijklmnop'

function fakePush(answer: () => Promise<'sent' | 'gone' | 'failed'> = async () => 'sent') {
  const sent: { token: string; message: PushMessage; jobId: string }[] = []
  const push: PushSender = {
    async send(token, message, jobId) {
      sent.push({ token, message, jobId })
      return answer()
    },
  }
  return { push, sent }
}

const readyTrades = () => Array.from({ length: 12 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)), tx: `tx${i}` }))

test('push: the phone that waited is told once, with the words only, and no Coingecko call is added', async () => {
  const plain = setup(fakeCoingecko(readyTrades()))
  const before = await plain.jobs.start(WALLET, [WALLET], 'UTC')
  await plain.jobs.idle()
  const without = (await plain.jobs.get(before.id))!

  const fake = fakeCoingecko(readyTrades())
  const { push, sent } = fakePush()
  const { jobs, cache, lines } = setup(fake, { push })
  const started = await jobs.start(WALLET, [WALLET], 'UTC')
  assert.equal(await jobs.registerPush(started, PHONE), 'kept')
  await jobs.idle()
  const job = (await jobs.get(started.id))!
  assert.equal(job.status, 'ready')
  assert.deepEqual(sent, [{ token: PHONE, message: PUSH_READY, jobId: started.id }])
  // The token is gone with the notification, and never in a log line.
  assert.equal((await cache.getMany([`push:${started.id}`])).size, 0)
  assert.ok(lines.includes('push sent'))
  assert.ok(lines.every((line) => !line.includes(PHONE) && !line.includes(WALLET)))
  // The same calls as a recap without push.
  assert.equal(job.calls, without.calls)

  // Opening it again tells nobody twice.
  await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  assert.equal(sent.length, 1)
})

test('push: a recap without enough data says Mittens is done, a failed one says nothing', async () => {
  const few = fakePush()
  const small = setup(fakeCoingecko([{ wallet: WALLET, time: jan(1), tx: 'tx0' }]), { push: few.push })
  const job = await small.jobs.start(WALLET, [WALLET], 'UTC')
  await small.jobs.registerPush(job, PHONE)
  await small.jobs.idle()
  assert.equal((await small.jobs.get(job.id))!.status, 'not_enough_data')
  assert.deepEqual(few.sent.map((item) => item.message), [PUSH_DONE])

  const none = fakePush()
  const broken = setup(fakeCoingecko(readyTrades(), { failFirst: 1_000 }), { push: none.push })
  const failing = await broken.jobs.start(WALLET, [WALLET], 'UTC')
  await broken.jobs.registerPush(failing, PHONE)
  await broken.jobs.idle()
  assert.equal((await broken.jobs.get(failing.id))!.status, 'failed')
  assert.equal(none.sent.length, 0)
  assert.equal((await broken.cache.getMany([`push:${failing.id}`])).size, 0)
})

test('push: FCM that fails or throws never changes the recap', async () => {
  for (const answer of [async () => 'failed' as const, async () => 'gone' as const, () => Promise.reject(new Error('down'))]) {
    const { push } = fakePush(answer)
    const { jobs, lines } = setup(fakeCoingecko(readyTrades()), { push })
    const job = await jobs.start(WALLET, [WALLET], 'UTC')
    await jobs.registerPush(job, PHONE)
    await jobs.idle()
    assert.equal((await jobs.get(job.id))!.status, 'ready')
    assert.ok(lines.some((line) => /^push (failed|gone)$/.test(line)))
  }
})

test('push: a job that is done keeps no token, and without FCM push is off', async () => {
  const { push, sent } = fakePush()
  const { jobs, cache } = setup(fakeCoingecko(readyTrades()), { push })
  const job = await jobs.start(WALLET, [WALLET], 'UTC')
  await jobs.idle()
  const done = (await jobs.get(job.id))!
  assert.equal(await jobs.registerPush(done, PHONE), 'done')
  assert.equal((await cache.getMany([`push:${job.id}`])).size, 0)
  assert.equal(sent.length, 0)

  const off = setup(fakeCoingecko(readyTrades()))
  const other = await off.jobs.start(WALLET, [WALLET], 'UTC')
  assert.equal(off.jobs.pushOn, false)
  assert.equal(await off.jobs.registerPush(other, PHONE), 'off')
  assert.equal((await off.cache.getMany([`push:${other.id}`])).size, 0)
})

test('push route: signed in only, own job only, a token only; old apps see no change', async () => {
  const { push } = fakePush()
  const { jobs } = setup(fakeCoingecko(readyTrades()), { push })
  let signedIn: string | null = WALLET
  const app = createApp({ auth: { readSession: () => signedIn } as unknown as Auth, jobs })
  const post = (id: string, body: unknown) => app.request(`/recap/${id}/push`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) })
  const asked = await app.request('/recap', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wallets: [WALLET], timeZone: 'UTC' }) })
  const first = (await asked.json()) as { jobId: string; push?: boolean; status: string }
  assert.equal(first.push, true, 'a job that is not done says the server can tell the phone')

  assert.equal((await post(first.jobId, { token: 'bad token!' })).status, 400)
  assert.equal((await post(first.jobId, 'not json')).status, 400)
  assert.equal((await post(first.jobId, { token: PHONE.repeat(20) })).status, 400)
  assert.equal((await post('no-such-job', { token: PHONE })).status, 404)
  const kept = await post(first.jobId, { token: PHONE })
  assert.equal(kept.status, 200)
  assert.deepEqual(await kept.json(), { push: 'kept' })
  signedIn = OTHER
  assert.equal((await post(first.jobId, { token: PHONE })).status, 404, 'not the owner')
  signedIn = null
  assert.equal((await post(first.jobId, { token: PHONE })).status, 401)
  signedIn = WALLET
  await jobs.idle()
  const ready = (await (await app.request(`/recap/${first.jobId}`)).json()) as { status: string; push?: boolean }
  assert.equal(ready.status, 'ready')
  assert.equal(ready.push, undefined, 'a job that is done has no push flag')

  // Without FCM: no flag on any job, and the route says push is off.
  const off = setup(fakeCoingecko(readyTrades()))
  const plain = createApp({ auth: { readSession: () => WALLET } as unknown as Auth, jobs: off.jobs })
  const answer = (await (await plain.request('/recap', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wallets: [WALLET], timeZone: 'UTC' }) })).json()) as { jobId: string; push?: boolean }
  assert.equal(answer.push, undefined)
  assert.equal((await plain.request(`/recap/${answer.jobId}/push`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: PHONE }) })).status, 404)
  await off.jobs.idle()
})
