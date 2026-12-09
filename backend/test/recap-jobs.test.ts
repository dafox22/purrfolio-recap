import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Coingecko } from '../src/coingecko.ts'
import { RecapJobs } from '../src/recap-jobs.ts'
import { MemoryStore } from '../src/store.ts'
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
const COIN_IDS: Record<string, string> = { usdc: 'usd-coin', usdt: 'tether' }

// A stand in for Coingecko wallet trades: filters by wallet and window, pages by cursor.
function fakeCoingecko(trades: FakeTrade[], options: { endless?: boolean; failFirst?: number } = {}) {
  let failures = options.failFirst ?? 0
  const state = { requests: 0, keySeen: '' }
  const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
    state.requests++
    state.keySeen = (init?.headers as Record<string, string>)['x-cg-pro-api-key']
    if (failures > 0) {
      failures--
      return new Response('busy', { status: 429 })
    }
    const url = new URL(String(input))
    if (url.pathname.includes('/tokens/multi/')) {
      const addresses = url.pathname.split('/').at(-1)!.split(',')
      const data = addresses.filter((address) => COIN_IDS[address]).map((address) => ({ attributes: { address, symbol: address.toUpperCase(), coingecko_coin_id: COIN_IDS[address] } }))
      return Response.json({ data })
    }
    if (url.pathname.endsWith('/coins/markets')) {
      return Response.json(url.searchParams.get('category') === 'stablecoins' ? Object.values(COIN_IDS).map((id) => ({ id })) : [])
    }
    const wallet = url.pathname.split('/')[7]
    const from = Number(url.searchParams.get('from'))
    const to = Number(url.searchParams.get('to'))
    assert.ok(to - from <= 30 * DAY, 'window is 30 days at most')
    assert.ok(to * 1000 <= NOW, 'to is not in the future')
    assert.equal(url.searchParams.get('per_page'), String(PAGE_SIZE))
    if (options.endless) {
      const data = Array.from({ length: PAGE_SIZE }, (_, i) => row({ wallet, time: from + i, tx: `tx${state.requests}_${i}` }, state.requests * 1000 + i))
      return Response.json({ data, meta: { next_cursor: 'more' } })
    }
    const rows = trades
      .map((trade, index) => ({ trade, index }))
      .filter(({ trade }) => trade.wallet === wallet && trade.time >= from && trade.time < to)
      .sort((a, b) => b.trade.time - a.trade.time)
    const offset = Number(url.searchParams.get('cursor') ?? 0)
    const page = rows.slice(offset, offset + PAGE_SIZE)
    const next = offset + PAGE_SIZE < rows.length ? String(offset + PAGE_SIZE) : null
    return Response.json({ data: page.map(({ trade, index }) => row(trade, index)), meta: { next_cursor: next } })
  }) as typeof fetch
  const coingecko = new Coingecko({ apiKey: 'test-key', fetchFn, sleep: async () => {}, now: () => NOW, maxPerMinute: 1_000_000 })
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

async function run(trades: FakeTrade[], wallets = [WALLET], options: Parameters<typeof fakeCoingecko>[1] = {}) {
  const fake = fakeCoingecko(trades, options)
  const lines: string[] = []
  const tokens = new Tokens({ coingecko: fake.coingecko, store: new MemoryStore(() => NOW) })
  const jobs = new RecapJobs({ coingecko: fake.coingecko, tokens, now: () => NOW, log: (line) => lines.push(line) })
  const job = jobs.start(wallets[0], wallets, 'UTC')
  await jobs.idle()
  return { job, jobs, lines, ...fake }
}

test('windows cover the year up to now, 30 days each', () => {
  const windows = yearWindows(2026, NOW)
  assert.equal(windows[0].from, Date.UTC(2026, 0, 1) / 1000)
  assert.equal(windows.at(-1)!.to, NOW / 1000 - 60)
  for (let i = 1; i < windows.length; i++) assert.equal(windows[i].from, windows[i - 1].to)
  assert.ok(windows.every((window) => window.to - window.from <= 30 * DAY))
  assert.equal(yearWindows(2026, Date.UTC(2027, 5, 1)).at(-1)!.to, Date.UTC(2027, 0, 1) / 1000)
})

test('enough trades on enough days is ready', async () => {
  const trades = Array.from({ length: 12 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 6)), tx: `tx${i}` }))
  const { job, lines } = await run(trades)
  assert.equal(job.status, 'ready')
  assert.deepEqual(job.summary, { trades: 12, activeDays: 6 })
  assert.equal(job.calls, yearWindows(2026, NOW).length + TOKEN_CALLS)
  assert.equal(job.decisions?.length, 12)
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
  assert.deepEqual(job.summary, { trades: 9, activeDays: 9 })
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
  assert.deepEqual(both.job.summary, { trades: 12, activeDays: 6 })
})

test('a wallet with more than one page is read to the end', async () => {
  const trades = Array.from({ length: 700 }, (_, i) => ({ wallet: WALLET, time: jan(1 + (i % 20), i % 24) + i, tx: `tx${i}` }))
  const { job } = await run(trades)
  assert.equal(job.summary?.trades, 700)
})

test('a wallet that fills 40 pages in one window gets the bot answer', async () => {
  const { job, jobs, lines, state } = await run([], [WALLET], { endless: true })
  assert.equal(job.status, 'bot')
  assert.equal(job.botWallet, WALLET)
  assert.deepEqual(jobs.stats, { finished: 1, botCapHits: 1 })
  assert.ok(lines.includes('bot cap hit: 1 of 1 recaps so far'))
  assert.ok(state.requests >= MAX_PAGES_PER_WINDOW)
  assert.ok(lines.every((line) => !line.includes(WALLET)), 'no address in the logs')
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
  assert.equal(job.calls, yearWindows(2026, NOW).length + 3 + TOKEN_CALLS)
})

test('the same wallet set reuses its job', async () => {
  const fake = fakeCoingecko([])
  const tokens = new Tokens({ coingecko: fake.coingecko, store: new MemoryStore(() => NOW) })
  const jobs = new RecapJobs({ coingecko: fake.coingecko, tokens, now: () => NOW, log: () => {} })
  const first = jobs.start(WALLET, [WALLET, OTHER], 'UTC')
  assert.equal(jobs.start(WALLET, [WALLET, OTHER], 'UTC').id, first.id)
  assert.notEqual(jobs.start(WALLET, [WALLET], 'UTC').id, first.id)
  await jobs.idle()
})
