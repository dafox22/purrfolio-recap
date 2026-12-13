// Reads every trade of one wallet for a year from Coingecko wallet trades.
// Facts checked against the live API on 9 Dec 2026:
// - from and to must come together, the window is 30 days at most
// - to must not be in the future
// - both take UNIX seconds, and both are inclusive to the second (checked 13 Dec: a row at second t
//   comes with from=t and with to=t). So a row exactly where one window ends and the next begins
//   comes twice; it is counted once because rows are told apart by their id (fetchWalletYear).
//   (With a date like 2026-12-09, to=2026-12-09 is its first second, which reads as "exclusive".)
// - a full page has 300 rows and meta.next_cursor, rows come newest first

import type { CallCounter, Coingecko } from './coingecko.ts'

export const PAGE_SIZE = 300
// Bot rules. A wallet that breaks one of them trades like a bot and gets no recap.
// Foxy, 9 Dec: first 50 pages per 30 day window, then "a little stricter" after a wallet with
// about 29,500 rows a year slipped through. Numbers picked by Claude:
// - 40 pages (12,000 rows) in one 30 day window
// - 25,000 rows in the whole year
export const MAX_PAGES_PER_WINDOW = 40
export const MAX_ROWS_PER_YEAR = 25_000
const WINDOW_SECONDS = 30 * 24 * 60 * 60

export interface Trade {
  id: string
  // The wallet whose trades were asked for. Not always the signer: a DCA fill is signed by a keeper.
  wallet: string
  txHash: string
  // UNIX seconds
  time: number
  signer: string
  dex: string
  fromToken: string
  toToken: string
  fromAmount: number
  toAmount: number
  // USD price of one unit of the from token and of the to token at the trade.
  fromPrice: number
  toPrice: number
  usd: number
  anomalous: boolean
}

export class BotCapError extends Error {
  constructor() {
    super('page cap hit')
  }
}

export interface TimeWindow {
  from: number
  to: number
}

// 30 day windows that cover the year up to now. Times are UNIX seconds, the year is UTC.
export function yearWindows(year: number, nowMs: number): TimeWindow[] {
  const start = Date.UTC(year, 0, 1) / 1000
  // A minute of slack, because "to" must not be in the future on Coingecko's clock.
  const end = Math.min(Date.UTC(year + 1, 0, 1) / 1000, Math.floor(nowMs / 1000) - 60)
  const windows: TimeWindow[] = []
  for (let from = start; from < end; from += WINDOW_SECONDS) {
    windows.push({ from, to: Math.min(from + WINDOW_SECONDS, end) })
  }
  return windows
}

export async function fetchWindow(
  coingecko: Coingecko,
  wallet: string,
  window: TimeWindow,
  counter?: CallCounter,
  stopped?: () => boolean,
  // Shared by all windows of one wallet: counts its rows of the year.
  year: { rows: number } = { rows: 0 },
): Promise<Trade[]> {
  const trades: Trade[] = []
  let cursor: string | null = null
  for (let page = 1; ; page++) {
    if (stopped?.()) return trades
    const query = `from=${window.from}&to=${window.to}&per_page=${PAGE_SIZE}` + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : '')
    const body = await coingecko.get(`/onchain/networks/solana/wallets/${wallet}/trades?${query}`, counter)
    const rows = body?.data ?? []
    for (const row of rows) trades.push(toTrade(row, wallet))
    year.rows += rows.length
    if (year.rows > MAX_ROWS_PER_YEAR) throw new BotCapError()
    cursor = body?.meta?.next_cursor ?? null
    if (!cursor) return trades
    if (page >= MAX_PAGES_PER_WINDOW) throw new BotCapError()
  }
}

// All trades of one wallet in the year, oldest first. Throws BotCapError when a bot rule is broken.
export async function fetchWalletYear(
  coingecko: Coingecko,
  wallet: string,
  year: number,
  nowMs: number,
  counter?: CallCounter,
): Promise<Trade[]> {
  const windows = yearWindows(year, nowMs)
  if (windows.length === 0) return []
  // The newest window goes first and alone: a bot is usually busy right now, so its cap shows up
  // after 40 calls instead of after 40 calls in every window at once.
  const seenRows = { rows: 0 }
  const newest = await fetchWindow(coingecko, wallet, windows[windows.length - 1], counter, undefined, seenRows)
  let stop = false
  const older = await Promise.all(
    windows.slice(0, -1).map((window) =>
      fetchWindow(coingecko, wallet, window, counter, () => stop, seenRows).catch((error) => {
        // One window failed or hit the cap: the others can stop asking.
        stop = true
        throw error
      }),
    ),
  )
  const parts = [...older, newest]
  const seen = new Set<string>()
  const trades: Trade[] = []
  for (const trade of parts.flat()) {
    if (seen.has(trade.id)) continue
    seen.add(trade.id)
    trades.push(trade)
  }
  return trades.sort((a, b) => a.time - b.time)
}

function toTrade(row: { id?: string; attributes?: Record<string, unknown> }, wallet: string): Trade {
  const a = row.attributes ?? {}
  return {
    id: String(row.id),
    wallet,
    txHash: String(a.tx_hash),
    time: Math.floor(Date.parse(String(a.block_timestamp)) / 1000),
    signer: String(a.tx_from_address),
    dex: String(a.pool_dex),
    fromToken: String(a.from_token_address),
    toToken: String(a.to_token_address),
    fromAmount: Number(a.from_token_amount),
    toAmount: Number(a.to_token_amount),
    fromPrice: Number(a.price_from_in_usd),
    toPrice: Number(a.price_to_in_usd),
    usd: Number(a.volume_in_usd),
    anomalous: a.is_anomalous === true,
  }
}
