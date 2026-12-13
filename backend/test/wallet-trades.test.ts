// Reading one wallet's year: the wallet PnL check for a wallet that never traded, and no pages
// past the one that breaks the 25,000 row rule.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CallCapError, Coingecko } from '../src/coingecko.ts'
import { BotCapError, fetchWalletYear, MAX_ROWS_PER_YEAR, PAGE_SIZE, yearWindows } from '../src/trades.ts'

const NOW = Date.UTC(2026, 11, 9, 18, 0, 0)
const WALLET = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const WINDOWS = yearWindows(2026, NOW)

interface PnlAnswer {
  status?: number
  body?: unknown
}

// rowsIn(i): how many rows the i-th 30 day window holds (0 is January). Pages come after a moment
// that differs by window, and many may be asked for at once, so the windows really overlap.
function fakeCoingecko(rowsIn: (window: number) => number, pnl: PnlAnswer = {}) {
  const state = { trades: 0, pnl: 0 }
  const fetchFn = (async (input: string | URL | Request) => {
    const url = new URL(String(input))
    const from = Number(url.searchParams.get('from'))
    await new Promise((resolve) => setTimeout(resolve, 1 + (Math.abs(from) % 7)))
    if (url.pathname.endsWith('/pnl')) {
      state.pnl++
      assert.equal(url.searchParams.get('networks'), 'solana')
      return Response.json(pnl.body ?? {}, { status: pnl.status ?? 200 })
    }
    state.trades++
    const window = WINDOWS.findIndex((w) => w.from === from)
    assert.ok(window >= 0)
    const count = rowsIn(window)
    const offset = Number(url.searchParams.get('cursor') ?? 0)
    const data = Array.from({ length: Math.max(0, Math.min(PAGE_SIZE, count - offset)) }, (_, i) => ({
      id: `w${window}_${offset + i}`,
      attributes: { tx_hash: `tx${window}_${offset + i}`, tx_from_address: WALLET, block_timestamp: new Date((from + 1 + offset + i) * 1000).toISOString(), from_token_address: 'a', to_token_address: 'b' },
    }))
    return Response.json({ data, meta: { next_cursor: offset + PAGE_SIZE < count ? String(offset + PAGE_SIZE) : null } })
  }) as typeof fetch
  return { state, coingecko: new Coingecko({ apiKey: 'k', fetchFn, sleep: async () => {}, now: () => NOW, maxPerMinute: 1_000_000, maxConcurrent: 64 }) }
}

const pnlOf = (tokens: number) => ({ body: { data: { attributes: { total_tokens: tokens, networks: [{ network: 'solana', tokens }], token_stats: tokens > 0 ? [{ address: 'a' }] : [] } } } })

test('a wallet that never traded: the newest window and its PnL, no older window', async () => {
  const { state, coingecko } = fakeCoingecko(() => 0, pnlOf(0))
  const counter = { calls: 0 }
  assert.deepEqual(await fetchWalletYear(coingecko, WALLET, 2026, NOW, counter), [])
  assert.deepEqual(state, { trades: 1, pnl: 1 })
  assert.equal(counter.calls, 2)
})

test('a wallet that traded early in the year: its PnL says so and every window is read', async () => {
  const { state, coingecko } = fakeCoingecko((window) => (window === 0 ? 14 : 0), pnlOf(3))
  const trades = await fetchWalletYear(coingecko, WALLET, 2026, NOW)
  assert.equal(trades.length, 14)
  assert.deepEqual(state, { trades: WINDOWS.length, pnl: 1 })
})

test('a PnL that fails, is missing or says something else costs nothing of the year: every window is read', async () => {
  const answers: PnlAnswer[] = [
    { status: 500 },
    { status: 404 },
    { body: {} },
    { body: { data: { attributes: { total_tokens: 0, networks: [{ network: 'solana', tokens: 2 }], token_stats: [] } } } },
    { body: { data: { attributes: { total_tokens: 0, token_stats: [{ address: 'a' }] } } } },
    { body: { data: { attributes: { total_tokens: '0', token_stats: [] } } } },
  ]
  for (const answer of answers) {
    const { state, coingecko } = fakeCoingecko((window) => (window === 3 ? 20 : 0), answer)
    const trades = await fetchWalletYear(coingecko, WALLET, 2026, NOW)
    assert.equal(trades.length, 20, JSON.stringify(answer))
    assert.equal(state.trades, WINDOWS.length)
  }
})

test('a wallet busy in the last 30 days needs no PnL', async () => {
  const { state, coingecko } = fakeCoingecko((window) => (window === WINDOWS.length - 1 ? 5 : 2), pnlOf(0))
  const trades = await fetchWalletYear(coingecko, WALLET, 2026, NOW)
  assert.equal(trades.length, 5 + 2 * (WINDOWS.length - 1))
  assert.equal(state.pnl, 0)
})

test('a recap out of calls at the PnL stops there, as at any other call', async () => {
  const { coingecko } = fakeCoingecko(() => 0, pnlOf(0))
  await assert.rejects(fetchWalletYear(coingecko, WALLET, 2026, NOW, { calls: 0, max: 1 }), CallCapError)
})

test('a bot is caught by the page that breaks the 25,000 row rule, with no page after it', async () => {
  // 3,000 rows in every window: page 84 brings row 25,001.
  const { state, coingecko } = fakeCoingecko(() => 3_000)
  await assert.rejects(fetchWalletYear(coingecko, WALLET, 2026, NOW), BotCapError)
  // Pages still on their way when the rule broke are counted too.
  await new Promise((resolve) => setTimeout(resolve, 50))
  assert.equal(state.trades, Math.ceil((MAX_ROWS_PER_YEAR + 1) / PAGE_SIZE))
  assert.equal(state.pnl, 0)
})

test('a wallet with exactly 25,000 rows is no bot and every row is read', async () => {
  const { state, coingecko } = fakeCoingecko((window) => (window < 4 ? 2_084 : 2_083))
  assert.equal(WINDOWS.length, 12)
  const trades = await fetchWalletYear(coingecko, WALLET, 2026, NOW)
  assert.equal(trades.length, MAX_ROWS_PER_YEAR)
  assert.equal(new Set(trades.map((trade) => trade.id)).size, MAX_ROWS_PER_YEAR)
  assert.equal(state.trades, 4 * 7 + 8 * 7)
})

test('a wallet that fills 40 pages in one window is still a bot', async () => {
  const { coingecko } = fakeCoingecko((window) => (window === 5 ? 40 * PAGE_SIZE + 1 : 10))
  await assert.rejects(fetchWalletYear(coingecko, WALLET, 2026, NOW), BotCapError)
})
