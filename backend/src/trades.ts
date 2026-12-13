// Reads every trade of one wallet for a year from Coingecko wallet trades.
// Facts checked against the live API on 9 Dec 2026:
// - from and to must come together, the window is 30 days at most
// - to must not be in the future
// - both take UNIX seconds, and both are inclusive to the second (checked 13 Dec: a row at second t
//   comes with from=t and with to=t). So a row exactly where one window ends and the next begins
//   comes twice; it is counted once because rows are told apart by their id (fetchWalletYear).
//   (With a date like 2026-12-09, to=2026-12-09 is its first second, which reads as "exclusive".)
// - a full page has 300 rows and meta.next_cursor, rows come newest first

import { CallCapError, type CallCounter, type Coingecko } from './coingecko.ts'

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

// Shared by all windows of one wallet: its rows of the year, and its pages being asked for.
// A page is not asked for while the pages already on their way could break the 25,000 row rule
// alone: a bot is then caught by the page that breaks the rule, with no pages after it. Which
// pages are read and the verdict stay the same, only their order changes near the rule.
export class YearRows {
  rows = 0
  private asking = 0
  private waiting: (() => void)[] = []

  async ask<T>(page: () => Promise<T>): Promise<T> {
    while (this.asking > 0 && this.rows + (this.asking + 1) * PAGE_SIZE > MAX_ROWS_PER_YEAR) {
      await new Promise<void>((resolve) => this.waiting.push(resolve))
    }
    this.asking++
    try {
      return await page()
    } finally {
      this.asking--
      for (const wake of this.waiting.splice(0)) wake()
    }
  }
}

export async function fetchWindow(
  coingecko: Coingecko,
  wallet: string,
  window: TimeWindow,
  counter?: CallCounter,
  stopped?: () => boolean,
  year: YearRows = new YearRows(),
): Promise<Trade[]> {
  const trades: Trade[] = []
  let cursor: string | null = null
  for (let page = 1; ; page++) {
    if (stopped?.()) return trades
    const query = `from=${window.from}&to=${window.to}&per_page=${PAGE_SIZE}` + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : '')
    const body = await year.ask(async () => {
      // A page that waited for its turn is not asked for once a rule is broken: the window that
      // broke it has not thrown yet when the waiting pages are woken.
      if (stopped?.() || year.rows > MAX_ROWS_PER_YEAR) return null
      const body = await coingecko.get(`/onchain/networks/solana/wallets/${wallet}/trades?${query}`, counter)
      // Counted before the next page may go, so the rule above sees these rows.
      year.rows += body?.data?.length ?? 0
      return body
    })
    if (body === null) return trades
    const rows = body?.data ?? []
    for (const row of rows) trades.push(toTrade(row, wallet))
    if (year.rows > MAX_ROWS_PER_YEAR) throw new BotCapError()
    cursor = body?.meta?.next_cursor ?? null
    if (!cursor) return trades
    if (page >= MAX_PAGES_PER_WINDOW) throw new BotCapError()
  }
}

// Whether Coingecko's wallet PnL says the wallet never traded a token on Solana. Its numbers are
// for all time, so "never" also means "not this year". Checked on 13 Dec 2026: a wallet without
// trades has total_tokens 0, and the PnL of two wallets read in full lists every token they traded
// in 2026. Any doubt (an error, another answer) is "maybe", and the windows are read as before.
export async function neverTraded(coingecko: Coingecko, wallet: string, counter?: CallCounter): Promise<boolean> {
  try {
    const body = await coingecko.get(`/onchain/wallets/${wallet}/pnl?networks=solana&per_page=1`, counter)
    const attributes = body?.data?.attributes
    const solana = Array.isArray(attributes?.networks) ? attributes.networks.find((n: { network?: string }) => n?.network === 'solana') : undefined
    const stats = attributes?.token_stats
    return attributes?.total_tokens === 0 && Array.isArray(stats) && stats.length === 0 && (solana === undefined || solana.tokens === 0)
  } catch (error) {
    if (error instanceof CallCapError) throw error
    return false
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
  const seenRows = new YearRows()
  const newest = await fetchWindow(coingecko, wallet, windows[windows.length - 1], counter, undefined, seenRows)
  // Nothing in the last 30 days: a wallet that never traded on Solana needs no more windows.
  if (newest.length === 0 && windows.length > 1 && (await neverTraded(coingecko, wallet, counter))) return []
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
