// The shared cache: token facts, category lists, the SOL line. Popular tokens are fetched once for
// all users. In memory for now; the hosted version keeps the same shape in a database table.

export interface Store {
  getMany<T>(keys: string[]): Promise<Map<string, T>>
  setMany<T>(entries: [string, T][], keepMs: number): Promise<void>
  // Reads a value and removes it in one step: only one caller ever gets it.
  take<T>(key: string): Promise<T | null>
  // Puts a mark under `key` unless one is kept there already, in one step: true for the one
  // caller that put it.
  claim(key: string, keepMs: number): Promise<boolean>
}

export class MemoryStore implements Store {
  private now: () => number
  private kept = new Map<string, { until: number; value: unknown }>()

  constructor(now: () => number = Date.now) {
    this.now = now
  }

  async getMany<T>(keys: string[]): Promise<Map<string, T>> {
    const found = new Map<string, T>()
    for (const key of keys) {
      const entry = this.kept.get(key)
      if (!entry) continue
      if (entry.until <= this.now()) this.kept.delete(key)
      else found.set(key, entry.value as T)
    }
    return found
  }

  async setMany<T>(entries: [string, T][], keepMs: number): Promise<void> {
    const until = this.now() + keepMs
    for (const [key, value] of entries) this.kept.set(key, { until, value })
  }

  async take<T>(key: string): Promise<T | null> {
    const entry = this.kept.get(key)
    this.kept.delete(key)
    return entry && entry.until > this.now() ? (entry.value as T) : null
  }

  async claim(key: string, keepMs: number): Promise<boolean> {
    const entry = this.kept.get(key)
    if (entry && entry.until > this.now()) return false
    this.kept.set(key, { until: this.now() + keepMs, value: true })
    return true
  }
}

// How long to keep something that stays to the end of the recap year (Foxy, 11 Dec: what was
// read once is not read again this year). The year ends in UTC, like the cleanup in the database.
// After the year it is kept for `afterMs`, as it was before.
export function keepToYearEnd(now: number, year: number, afterMs: number): number {
  return Math.max(Date.UTC(year + 1, 0, 1) - now, afterMs)
}

export async function getOne<T>(store: Store, key: string): Promise<T | null> {
  return (await store.getMany<T>([key])).get(key) ?? null
}
