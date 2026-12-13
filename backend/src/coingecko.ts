// The only place that talks to Coingecko. The key stays on the server and is never logged.
// Keeps under the plan's calls per minute, retries with backoff and counts calls per recap.

const BASE_URL = 'https://pro-api.coingecko.com/api/v3'
const MAX_ATTEMPTS = 5
const RESERVE_BLOCK = 20

export interface CallCounter {
  calls: number
  // The ceiling of one recap: no call is made once `calls` has reached it.
  max?: number
  // Asks for more room once `calls` has reached `max` (the owner's day is reserved in parts,
  // owner-budget.ts). True when `max` grew. Left out, or removed, when no more can come.
  more?: () => Promise<boolean>
}

// A recap asked for more calls than one recap may make.
export class CallCapError extends Error {
  constructor() {
    super('the recap reached its ceiling of Coingecko calls')
  }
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
  // The shared limit, for when several servers run at once: asks a common counter for up to
  // `wanted` calls in the current minute and gets back how many it may make. Without it this
  // process counts alone.
  reserve?: (maxPerMinute: number, wanted: number) => Promise<number>
  maxConcurrent?: number
  // Told of every 429 answer (the Telegram alerts count them). Must not throw.
  onRateLimited?: () => void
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
  private reserve?: (maxPerMinute: number, wanted: number) => Promise<number>
  private stamps: number[] = []
  private allowance = { minute: 0, left: 0 }
  private rateLine: Promise<void> = Promise.resolve()
  private active = 0
  private waiting: (() => void)[] = []

  private onRateLimited: () => void
  constructor(options: CoingeckoOptions) {
    this.apiKey = options.apiKey
    this.baseUrl = options.baseUrl ?? BASE_URL
    this.onRateLimited = options.onRateLimited ?? (() => {})
    this.fetchFn = options.fetchFn ?? fetch
    this.maxPerMinute = options.maxPerMinute ?? 450
    this.reserve = options.reserve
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
        // Checked and counted in one step, before any wait: calls that run at the same time
        // cannot all pass the check and go past the ceiling together.
        // A wait for more room comes before the check, which is then made again.
        while (counter?.max !== undefined && counter.calls >= counter.max) {
          if (!counter.more || !(await counter.more())) throw new CallCapError()
        }
        if (counter) counter.calls++
        await this.waitForRate()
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
          if (response.status === 429) this.onRateLimited()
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

  // One caller at a time, so two calls never count the same free place.
  private waitForRate(): Promise<void> {
    const turn = this.rateLine.then(() => (this.reserve ? this.waitShared(this.reserve) : this.waitAlone()))
    this.rateLine = turn.catch(() => {})
    return turn
  }

  private async waitAlone() {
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

  // Calls are reserved in small blocks, so the common counter is asked once per block, not per call.
  // A block belongs to its minute: what is left of it when the minute ends is dropped.
  private async waitShared(reserve: (maxPerMinute: number, wanted: number) => Promise<number>) {
    for (;;) {
      const now = this.now()
      const minute = Math.floor(now / 60_000)
      if (this.allowance.minute === minute && this.allowance.left > 0) {
        this.allowance.left--
        return
      }
      const granted = await reserve(this.maxPerMinute, RESERVE_BLOCK)
      if (granted > 0) this.allowance = { minute: Math.floor(this.now() / 60_000), left: granted }
      else await this.sleep((minute + 1) * 60_000 - now + 50)
    }
  }
}

function backoff(attempt: number, retryAfter: string | null): number {
  const asked = Number(retryAfter)
  if (retryAfter && Number.isFinite(asked) && asked > 0) return Math.min(asked, 30) * 1000
  return Math.min(1000 * 2 ** (attempt - 1), 15_000)
}
