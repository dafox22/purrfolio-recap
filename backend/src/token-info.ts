// The slower facts about a token, one Coingecko call each, kept in the shared cache so a popular
// token is asked for once for all users:
// - Token Info: its onchain tags and how many wallets hold it today
// - the coin page: the Coingecko categories of a listed token
// - the holders chart: how the number of holders grew
// - the price chart of a listed coin: when it was first priced
// Used by crypto age (screen 5), the DNA (screen 6) and "You were early" (screen 7).

import { CallCapError, CoingeckoError, type CallCounter, type Coingecko } from './coingecko.ts'
import { keepToYearEnd, type Store } from './store.ts'
import { deferred, hasRoom, type Deferred } from './flight.ts'

const INFO_KEEP_MS = 24 * 60 * 60 * 1000
// Categories of a coin change rarely.
const CATEGORIES_KEEP_MS = 7 * 24 * 60 * 60 * 1000
const CHART_KEEP_MS = 24 * 60 * 60 * 1000
// The first price of a coin never changes.
const FIRST_PRICE_KEEP_MS = 30 * 24 * 60 * 60 * 1000
const SLICE = 24

export interface TokenInfo {
  address: string
  // Tags from Token Info, like "Pump Fun" or "Cat". Empty when Coingecko has none.
  tags: string[]
  // Wallets that hold the token today, when Coingecko counts them.
  holders: number | null
}

// One point of the holders chart: UNIX seconds and the number of holders.
export type HolderPoint = [number, number]

export class TokenInfos {
  private coingecko: Coingecko
  private store: Store
  private now: () => number
  private year: number | undefined
  // What this process is fetching right now, by cache key. A recap that needs the same token
  // waits for that call instead of paying its own (a wave of users shares the popular tokens).
  private inFlight = new Map<string, Promise<unknown>>()

  // With `year`, what was read about a token stays to the end of that year (Foxy, 11 Dec), so
  // a token costs its calls once. The holders "today" are then the holders of the day it was
  // first read. Without it the times above apply.
  constructor(options: { coingecko: Coingecko; store: Store; year?: number; now?: () => number }) {
    this.coingecko = options.coingecko
    this.store = options.store
    this.year = options.year
    this.now = options.now ?? Date.now
  }

  // Token Info for every address. What the cache has costs no call.
  async infos(addresses: string[], counter?: CallCounter): Promise<Map<string, TokenInfo>> {
    return this.cached(addresses, (address) => `info:${address}`, INFO_KEEP_MS, async (address) => {
      const body = await this.ask(`/onchain/networks/solana/tokens/${address}/info`, counter)
      const a = body?.data?.attributes ?? {}
      const holders = Number(a.holders?.count)
      return { address, tags: strings(a.categories), holders: Number.isFinite(holders) && holders > 0 ? holders : null }
    }, counter)
  }

  // The Coingecko categories of every listed coin.
  async categories(coinIds: string[], counter?: CallCounter): Promise<Map<string, string[]>> {
    return this.cached(coinIds, (id) => `coincat:${id}`, CATEGORIES_KEEP_MS, async (id) => {
      const body = await this.ask(`/coins/${encodeURIComponent(id)}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false`, counter)
      return strings(body?.categories)
    }, counter)
  }

  // The holders of a token over time, oldest first. Empty when Coingecko has no chart for it.
  async holderCharts(addresses: string[], counter?: CallCounter): Promise<Map<string, HolderPoint[]>> {
    return this.cached(addresses, (address) => `holders:${address}`, CHART_KEEP_MS, async (address) => {
      const body = await this.ask(`/onchain/networks/solana/tokens/${address}/holders_chart?days=max`, counter)
      const points: HolderPoint[] = []
      for (const row of body?.data?.attributes?.token_holders_list ?? []) {
        const at = typeof row?.[0] === 'number' ? row[0] : Date.parse(String(row?.[0])) / 1000
        const count = Number(row?.[1])
        if (Number.isFinite(at) && Number.isFinite(count)) points.push([Math.floor(at > 1e11 ? at / 1000 : at), count])
      }
      return points.sort((a, b) => a[0] - b[0])
    }, counter)
  }

  // When Coingecko first had a price for every listed coin: UNIX seconds, null without a chart.
  // The launch date of crypto age (screen 5). The top pool of a token is often much younger than
  // the token (all of $PENGU, $BONK, $JTO, $RAY and $W traded in a pool opened on 1 May 2026), and
  // the coin's genesis date is empty for nearly every Solana token. Checked on 17 tokens, 13 Dec:
  // the first price gave the right year for all of them, the top pool for 8.
  async firstPrices(coinIds: string[], counter?: CallCounter): Promise<Map<string, number | null>> {
    const kept = await this.cached(coinIds, (id) => `firstprice:${id}`, FIRST_PRICE_KEEP_MS, async (id) => {
      const body = await this.ask(`/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&days=max&interval=daily`, counter)
      let first = Infinity
      for (const point of Array.isArray(body?.prices) ? body.prices : []) {
        const at = Number(point?.[0])
        if (Number.isFinite(at) && at > 0) first = Math.min(first, at)
      }
      return { at: Number.isFinite(first) ? Math.floor(first / 1000) : null }
    }, counter)
    return new Map([...kept].map(([id, value]) => [id, value.at]))
  }

  // Only the first prices the cache has, without a call: for a recap at its ceiling of calls,
  // which still dates the coins other recaps already paid for (N2, build 10, Foxy, 14 Dec).
  async keptFirstPrices(coinIds: string[]): Promise<Map<string, number | null>> {
    const wanted = [...new Set(coinIds)]
    const kept = await this.store.getMany<{ at: number | null }>(wanted.map((id) => `firstprice:${id}`))
    const found = new Map<string, number | null>()
    for (const id of wanted) {
      const value = kept.get(`firstprice:${id}`)
      if (value !== undefined) found.set(id, value.at)
    }
    return found
  }

  // A token or coin Coingecko does not know answers 404 (checked live, 13 Dec): that is an empty
  // answer, not a failure, and it is kept like any answer. Every other error is thrown and nothing
  // is kept, also a 400: it says our request was wrong (a parameter Coingecko no longer takes),
  // and kept as empty it would stand for every token to the end of the year. The story that asked
  // is then partial and asks again next time (recap-jobs.ts).
  private async ask(path: string, counter?: CallCounter): Promise<any> {
    try {
      return await this.coingecko.get(path, counter)
    } catch (error) {
      if (error instanceof CoingeckoError && error.status === 404) return null
      throw error
    }
  }

  // What the cache has costs no call. What another recap of this process is fetching right now
  // is waited for. The rest is fetched with this recap's counter.
  private async cached<T>(
    ids: string[],
    keyOf: (id: string) => string,
    keepMs: number,
    fetchOne: (id: string) => Promise<T>,
    counter?: CallCounter,
  ): Promise<Map<string, T>> {
    const wanted = [...new Set(ids)]
    const kept = await this.store.getMany<T>(wanted.map(keyOf))
    const found = new Map<string, T>()
    const mine: string[] = []
    const theirs: [string, Promise<unknown>][] = []
    const claims = new Map<string, Deferred<T>>()
    // No await from the check to the claim: two recaps never both claim the same token.
    for (const id of wanted) {
      const value = kept.get(keyOf(id))
      if (value !== undefined) {
        found.set(id, value)
        continue
      }
      const flying = this.inFlight.get(keyOf(id))
      if (flying) {
        theirs.push([id, flying])
        continue
      }
      const claim = deferred<T>()
      claims.set(id, claim)
      this.inFlight.set(keyOf(id), claim.promise)
      mine.push(id)
    }
    const own = async () => {
      // In slices, each saved as soon as it is in: a job that runs out of time does not pay twice.
      for (let i = 0; i < mine.length; i += SLICE) {
        const slice = mine.slice(i, i + SLICE)
        try {
          const fresh = await Promise.all(slice.map(async (id) => [id, await fetchOne(id)] as [string, T]))
          const keep = this.year === undefined ? keepMs : keepToYearEnd(this.now(), this.year, keepMs)
          await this.store.setMany(fresh.map(([id, value]) => [keyOf(id), value] as [string, T]), keep)
          for (const [id, value] of fresh) {
            found.set(id, value)
            claims.get(id)!.resolve(value)
          }
        } catch (error) {
          // Everyone who waits for these gets the error, never an empty answer that could be kept.
          for (const id of mine.slice(i)) {
            claims.get(id)!.reject(error)
            this.inFlight.delete(keyOf(id))
          }
          throw error
        }
        for (const id of slice) this.inFlight.delete(keyOf(id))
      }
    }
    const waited = async () => {
      await Promise.all(
        theirs.map(async ([id, flying]) => {
          try {
            found.set(id, (await flying) as T)
          } catch (error) {
            // The recap that asked first ran out of its own calls. This one asks with its own.
            if (!(error instanceof CallCapError) || !hasRoom(counter)) throw error
            const again = await this.cached([id], keyOf, keepMs, fetchOne, counter)
            if (again.has(id)) found.set(id, again.get(id)!)
          }
        }),
      )
    }
    await Promise.all([own(), waited()])
    return found
  }
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}
