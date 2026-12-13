// The calls of one signed in wallet's UTC day (OWNER_MAX_DAY_CALLS), reserved before they are
// made (Foxy, 13 Dec). Before this the calls were added when a recap ended, so five recaps of one
// wallet started at once each saw nothing spent and could make 5,000 calls together.
//
// A worker reserves its owner's day in parts of OWNER_RESERVE_STEP calls (atomically in the
// database, never past the day's number) and asks for the next part when it has used one. When it
// stops it gives back what it did not use. In parts, and not the whole rest of the day at once, so
// that the other recaps of the same wallet running beside it are not left with nothing.
//
// The database never stops a recap: when a reservation cannot be made, the recap's own ceiling
// holds and its calls are added to the day when it stops, as before.

import type { CallCounter } from './coingecko.ts'
import type { JobStore } from './job-store.ts'

export const OWNER_RESERVE_STEP = 100

export class OwnerBudget {
  private store: JobStore
  private owner: string
  // What this worker may make at most (the recap's own ceiling, less what it made before).
  private limit: number
  private dayMax: number
  private log: (line: string) => void
  // Reserved per UTC day (a worker may run over midnight).
  private reserved = new Map<string, number>()
  private asking: Promise<boolean> | null = null

  constructor(options: { store: JobStore; owner: string; limit: number; dayMax: number; log: (line: string) => void }) {
    this.store = options.store
    this.owner = options.owner
    this.limit = Math.max(0, options.limit)
    this.dayMax = options.dayMax
    this.log = options.log
  }

  // The counter of the worker, with the first part reserved.
  async counter(): Promise<CallCounter> {
    const counter: CallCounter = { calls: 0, max: 0 }
    counter.more = () => {
      // One request for room at a time: calls that wait at the same moment share it.
      this.asking ??= this.reserve(counter).finally(() => {
        this.asking = null
      })
      return this.asking
    }
    await this.reserve(counter)
    return counter
  }

  private total() {
    let total = 0
    for (const calls of this.reserved.values()) total += calls
    return total
  }

  // Reserves the next part. False when no more can come: the recap's ceiling or the day is used up.
  private async reserve(counter: CallCounter): Promise<boolean> {
    const want = Math.min(OWNER_RESERVE_STEP, this.limit - (counter.max ?? 0))
    if (want <= 0) {
      delete counter.more
      return false
    }
    try {
      const { day, granted } = await this.store.ownerReserve(this.owner, want, this.dayMax)
      if (granted > 0) {
        this.reserved.set(day, (this.reserved.get(day) ?? 0) + granted)
        counter.max = (counter.max ?? 0) + granted
      }
      if (granted < want) delete counter.more
      return granted > 0
    } catch {
      // The database failed: the recap's own ceiling holds, the calls are added when it stops.
      this.log('owner calls were not reserved')
      counter.max = this.limit
      delete counter.more
      return counter.calls < counter.max
    }
  }

  // When the worker stops: gives back what it did not use, newest day first, or adds what it
  // made past its reservations (when a reservation failed). Never throws.
  async settle(used: number): Promise<void> {
    let unused = this.total() - used
    if (unused < 0) {
      try {
        await this.store.ownerCalls(this.owner, -unused)
      } catch {
        this.log('owner calls were not saved')
      }
      return
    }
    for (const [day, calls] of [...this.reserved].reverse()) {
      const back = Math.min(unused, calls)
      if (back <= 0) break
      try {
        await this.store.ownerRelease(this.owner, day, back)
      } catch {
        // The wallet loses these calls for the day: the stop holds, a little early.
        this.log('owner calls were not given back')
        return
      }
      unused -= back
    }
  }
}
