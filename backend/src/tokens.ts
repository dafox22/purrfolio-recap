// What we know about a token, from Coingecko onchain data (tokens/multi, 50 tokens per call), and
// which tokens are SOL in another coat or a stablecoin (Coingecko category lists, once a day).

import type { CallCounter, Coingecko } from './coingecko.ts'
import type { TokenKind } from './decisions.ts'
import { getOne, type Store } from './store.ts'

export const TOKENS_PER_CALL = 50
const TOKEN_KEEP_MS = 12 * 60 * 60 * 1000
const LIST_KEEP_MS = 24 * 60 * 60 * 1000
const LIST_PAGE = 250

export const SOL_MINTS = new Set([
  'So11111111111111111111111111111111111111112', // wSOL
  'So11111111111111111111111111111111111111111', // native SOL placeholder
])

// Coingecko categories. A token in one of the first lists is treated like SOL, in one of the
// second like a stablecoin.
const SOL_LISTS = ['liquid-staked-sol', 'liquid-restaked-sol']
const STABLE_LISTS = ['stablecoins', 'yield-bearing-stablecoins']

export interface TokenFacts {
  address: string
  // False when Coingecko does not know the token. All other fields are then empty.
  known: boolean
  symbol: string | null
  name: string | null
  // The id of the coin on Coingecko, when it is listed there.
  coinId: string | null
  // The token's logo on Coingecko's image servers, when it has one.
  imageUrl: string | null
  priceUsd: number | null
  // Money in all its pools, and what traded in the last 24 hours. Both say if it "still trades".
  liquidityUsd: number | null
  volume24hUsd: number | null
  // UNIX seconds: when the oldest of its top pools was created. tokens/multi gives only one top
  // pool, the biggest today, which is often much younger than the token. Crypto age takes the
  // first price of a listed coin when it is earlier (TokenInfos.firstPrices).
  poolCreatedAt: number | null
}

export interface Kinds {
  sol: string[]
  stable: string[]
}

export class Tokens {
  private coingecko: Coingecko
  private store: Store

  constructor(options: { coingecko: Coingecko; store: Store }) {
    this.coingecko = options.coingecko
    this.store = options.store
  }

  // Facts for every address asked for. What the cache has costs no call.
  async facts(addresses: string[], counter?: CallCounter): Promise<Map<string, TokenFacts>> {
    const wanted = [...new Set(addresses)]
    const cached = await this.store.getMany<TokenFacts>(wanted.map(tokenKey))
    const found = new Map<string, TokenFacts>()
    // Facts kept before the logo was read are asked for again.
    for (const facts of cached.values()) if (facts.imageUrl !== undefined) found.set(facts.address, facts)

    const missing = wanted.filter((address) => !found.has(address))
    const batches: string[][] = []
    for (let i = 0; i < missing.length; i += TOKENS_PER_CALL) batches.push(missing.slice(i, i + TOKENS_PER_CALL))
    const fresh = (await Promise.all(batches.map((batch) => this.fetchBatch(batch, counter)))).flat()
    for (const facts of fresh) found.set(facts.address, facts)
    if (fresh.length > 0) await this.store.setMany(fresh.map((facts) => [tokenKey(facts.address), facts] as [string, TokenFacts]), TOKEN_KEEP_MS)
    return found
  }

  private async fetchBatch(batch: string[], counter?: CallCounter): Promise<TokenFacts[]> {
    const body = await this.coingecko.get(`/onchain/networks/solana/tokens/multi/${batch.join(',')}?include=top_pools`, counter)
    const pools = new Map<string, number>()
    for (const pool of body?.included ?? []) {
      const created = Date.parse(pool?.attributes?.pool_created_at)
      if (Number.isFinite(created)) pools.set(String(pool.id), Math.floor(created / 1000))
    }
    const byAddress = new Map<string, TokenFacts>()
    for (const row of body?.data ?? []) {
      const a = row?.attributes ?? {}
      const created: number[] = []
      for (const pool of row?.relationships?.top_pools?.data ?? []) {
        const at = pools.get(String(pool?.id))
        if (at !== undefined) created.push(at)
      }
      byAddress.set(String(a.address), {
        address: String(a.address),
        known: true,
        symbol: text(a.symbol),
        name: text(a.name),
        coinId: text(a.coingecko_coin_id),
        imageUrl: imageUrl(a.image_url),
        priceUsd: number(a.price_usd),
        liquidityUsd: number(a.total_reserve_in_usd),
        volume24hUsd: number(a.volume_usd?.h24),
        poolCreatedAt: created.length > 0 ? Math.min(...created) : null,
      })
    }
    // A token Coingecko does not know is remembered too, so it is not asked for again and again.
    return batch.map((address) => byAddress.get(address) ?? unknown(address))
  }

  // The coin ids that count as SOL and as stablecoins.
  async kinds(counter?: CallCounter): Promise<Kinds> {
    const kept = await getOne<Kinds>(this.store, 'kinds')
    if (kept) return kept
    const [sol, stable] = await Promise.all([this.members(SOL_LISTS, counter), this.members(STABLE_LISTS, counter)])
    const kinds = { sol, stable }
    await this.store.setMany([['kinds', kinds]], LIST_KEEP_MS)
    return kinds
  }

  private async members(categories: string[], counter?: CallCounter): Promise<string[]> {
    const ids = new Set<string>()
    for (const category of categories) {
      for (let page = 1; page <= 10; page++) {
        const rows = await this.coingecko.get(`/coins/markets?vs_currency=usd&category=${category}&per_page=${LIST_PAGE}&page=${page}`, counter)
        if (!Array.isArray(rows)) break
        for (const row of rows) if (typeof row?.id === 'string') ids.add(row.id)
        if (rows.length < LIST_PAGE) break
      }
    }
    return [...ids]
  }
}

// A token "still trades" when there is money in its pools and somebody traded it in the last day.
export const ALIVE_LIQUIDITY_USD = 1000

export function stillTrades(facts: TokenFacts | undefined): boolean {
  return !!facts && facts.known && (facts.liquidityUsd ?? 0) >= ALIVE_LIQUIDITY_USD && (facts.volume24hUsd ?? 0) > 0
}

// Tells a decision what each token is: SOL (also wrapped and staked), a stablecoin, or a token.
export function kindFinder(facts: Map<string, TokenFacts>, kinds: Kinds): (address: string) => TokenKind {
  const sol = new Set(kinds.sol)
  const stable = new Set(kinds.stable)
  return (address) => {
    if (SOL_MINTS.has(address)) return 'sol'
    const coinId = facts.get(address)?.coinId
    if (!coinId) return 'token'
    if (sol.has(coinId)) return 'sol'
    if (stable.has(coinId)) return 'stable'
    return 'token'
  }
}

const tokenKey = (address: string) => `token:${address}`

function unknown(address: string): TokenFacts {
  return { address, known: false, symbol: null, name: null, coinId: null, imageUrl: null, priceUsd: null, liquidityUsd: null, volume24hUsd: null, poolCreatedAt: null }
}

// Coingecko answers "missing.png" for a token without a logo: only a full https address counts.
function imageUrl(value: unknown): string | null {
  return typeof value === 'string' && value.startsWith('https://') && !value.includes('missing') ? value : null
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function number(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}
