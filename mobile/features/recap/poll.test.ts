import { describe, expect, it } from 'vitest'
import { countdownText, pollAfter, waitingOf } from '@/features/recap/poll'

describe('when the app asks again', () => {
  it('follows the server within 1 s and 60 s, and asks every 2 s when it says nothing', () => {
    expect(pollAfter({})).toBe(2000)
    expect(pollAfter({ nextPollMs: 7000 })).toBe(7000)
    expect(pollAfter({ nextPollMs: 10 })).toBe(1000)
    expect(pollAfter({ nextPollMs: 6 * 3600_000 })).toBe(60_000)
    expect(pollAfter({ nextPollMs: 'soon' })).toBe(2000)
    expect(pollAfter({ nextPollMs: Number.NaN })).toBe(2000)
  })
})

describe('a recap that waits for the next day', () => {
  const answer = { error: 'no new recap right now', reason: 'busy', jobId: 'abc', status: 'waiting', wallets: 1, resetAt: Date.UTC(2026, 11, 14), position: 12, nextPollMs: 60_000 }

  it('is read from the refusal the server sends past the day stop', () => {
    expect(waitingOf(answer)).toEqual({ jobId: 'abc', resetAt: Date.UTC(2026, 11, 14), position: 12, nextPollMs: 60_000 })
  })

  it('has no place when the server does not know it', () => {
    expect(waitingOf({ ...answer, position: undefined })?.position).toBeNull()
    expect(waitingOf({ ...answer, position: 0 })?.position).toBeNull()
  })

  it('is not made of another answer: a plain refusal, a running job, nothing', () => {
    expect(waitingOf({ error: 'no new recap right now', reason: 'busy' })).toBeNull()
    expect(waitingOf({ jobId: 'abc', status: 'running', wallets: 1 })).toBeNull()
    expect(waitingOf({ ...answer, resetAt: undefined })).toBeNull()
    expect(waitingOf(null)).toBeNull()
  })

  it('counts down as hours, minutes and seconds', () => {
    expect(countdownText(3725)).toBe('01:02:05')
    expect(countdownText(20 * 3600 + 59)).toBe('20:00:59')
    expect(countdownText(-4)).toBe('00:00:00')
  })
})
