// Small helpers for requests that several recaps share (one call, many waiters).

import type { CallCounter } from './coingecko.ts'

export interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (error: unknown) => void
}

// A promise settled from outside. A rejection nobody waits for is not reported as unhandled.
export function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((yes, no) => {
    resolve = yes
    reject = no
  })
  promise.catch(() => {})
  return { promise, resolve, reject }
}

// Whether a recap may still make a call (or may still get room for one, `more`).
export function hasRoom(counter: CallCounter | undefined): boolean {
  return !counter || counter.max === undefined || counter.calls < counter.max || counter.more !== undefined
}
