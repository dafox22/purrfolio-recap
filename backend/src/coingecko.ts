// The only place that talks to Coingecko. The key stays on the server and is never logged.
// Keeps under the plan's calls per minute, retries with backoff and counts calls per recap.

const BASE_URL = 'https://pro-api.coingecko.com/api/v3'
const MAX_ATTEMPTS = 5

export interface CallCounter {
  calls: number
}

export class CoingeckoError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export interface CoingeckoOptions {
  apiKey: string
  baseUrl?: string
  fetchFn?: typeof fetch
  // The Analyst plan allows 500 calls per minute. Stay a little under it.
  maxPerMinute?: number
  maxConcurrent?: number
  sleep?: (ms: number) => Promise<void>
  now?: () => number
}

export class Coingecko {
  private apiKey: string
  private baseUrl: string
  private fetchFn: typeof fetch
  private maxPerMinute: number
  private maxConcurrent: number
  private sleep: (ms: number) => Promise<void>
  private now: () => number
  private stamps: number[] = []
  private active = 0
  private waiting: (() => void)[] = []

  constructor(options: CoingeckoOptions) {
    this.apiKey = options.apiKey
    this.baseUrl = options.baseUrl ?? BASE_URL
    this.fetchFn = options.fetchFn ?? fetch
    this.maxPerMinute = options.maxPerMinute ?? 450
    this.maxConcurrent = options.maxConcurrent ?? 8
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
    this.now = options.now ?? Date.now
  }

  // GET a path such as "/onchain/networks/solana/tokens/multi/...". Returns the parsed JSON.
  async get(path: string, counter?: CallCounter): Promise<any> {
    await this.takeSlot()
    try {
      let lastError: unknown
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        await this.waitForRate()
        if (counter) counter.calls++
        let response: Response
        try {
          response = await this.fetchFn(this.baseUrl + path, {
            headers: { accept: 'application/json', 'x-cg-pro-api-key': this.apiKey },
          })
        } catch {
          // Network trouble. The error text is dropped on purpose: it can carry the URL.
          lastError = new CoingeckoError(0, 'network error')
          await this.sleep(backoff(attempt, null))
          continue
        }
        if (response.ok) return await response.json()
        if (response.status === 429 || response.status >= 500) {
          lastError = new CoingeckoError(response.status, `Coingecko answered ${response.status}`)
          await this.sleep(backoff(attempt, response.headers.get('retry-after')))
          continue
        }
        const body = (await response.json().catch(() => null)) as { status?: { error_message?: string }; error?: string } | null
        throw new CoingeckoError(response.status, body?.status?.error_message ?? body?.error ?? `Coingecko answered ${response.status}`)
      }
      throw lastError
    } finally {
      this.active--
      this.waiting.shift()?.()
    }
  }

  private async takeSlot() {
    if (this.active >= this.maxConcurrent) await new Promise<void>((resolve) => this.waiting.push(resolve))
    this.active++
  }

  private async waitForRate() {
    for (;;) {
      const now = this.now()
      this.stamps = this.stamps.filter((stamp) => now - stamp < 60_000)
      if (this.stamps.length < this.maxPerMinute) {
        this.stamps.push(now)
        return
      }
      await this.sleep(this.stamps[0] + 60_000 - now + 50)
    }
  }
}

function backoff(attempt: number, retryAfter: string | null): number {
  const asked = Number(retryAfter)
  if (retryAfter && Number.isFinite(asked) && asked > 0) return Math.min(asked, 30) * 1000
  return Math.min(1000 * 2 ** (attempt - 1), 15_000)
}
