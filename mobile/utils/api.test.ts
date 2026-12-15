import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The state of the app, moved by hand. Hoisted, because utils/app-front.ts listens as it loads.
const app = vi.hoisted(() => {
  const listeners = new Set<(state: string) => void>()
  const state = {
    currentState: 'active',
    addEventListener: (_: string, listener: (next: string) => void) => {
      listeners.add(listener)
      return { remove: () => listeners.delete(listener) }
    },
    turn(next: string) {
      state.currentState = next
      for (const listener of [...listeners]) listener(next)
    },
  }
  return state
})
vi.mock('react-native', async (importOriginal) => ({ ...(await importOriginal<object>()), AppState: app }))

const { api } = await import('@/utils/api')

const answer = () => Response.json({ seeker: true })
const noNetwork = () => Promise.reject(new TypeError('Network request failed'))

describe('requests around a visit to the wallet (Android 17, 15 Dec)', () => {
  const fetchFn = vi.fn()
  let now = Date.UTC(2026, 11, 15)
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', fetchFn)
    fetchFn.mockReset()
    app.currentState = 'active'
    // Each test is an hour after the one before: long after any return to the app.
    vi.setSystemTime((now += 60 * 60_000))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('waits while the wallet is on top, and goes out when the app is back', async () => {
    fetchFn.mockImplementation(async () => answer())
    app.turn('background')
    const asked = api.seeker('t')
    await vi.advanceTimersByTimeAsync(3_000)
    expect(fetchFn).not.toHaveBeenCalled()
    app.turn('active')
    await expect(asked).resolves.toEqual({ seeker: true })
    expect(fetchFn).toHaveBeenCalledTimes(1)
  })

  it('is sent again when the network is not open yet right after the return', async () => {
    fetchFn.mockImplementationOnce(noNetwork).mockImplementationOnce(noNetwork).mockImplementation(async () => answer())
    app.turn('background')
    app.turn('active')
    const asked = api.seeker('t')
    await vi.advanceTimersByTimeAsync(2_500)
    await expect(asked).resolves.toEqual({ seeker: true })
    expect(fetchFn).toHaveBeenCalledTimes(3)
  })

  it('a phone that is really offline is told so, after the two tries', async () => {
    fetchFn.mockImplementation(noNetwork)
    app.turn('background')
    app.turn('active')
    const asked = expect(api.seeker('t')).rejects.toMatchObject({ status: 0 })
    await vi.advanceTimersByTimeAsync(5_000)
    await asked
    expect(fetchFn).toHaveBeenCalledTimes(3)
  })

  it('without a visit to another app nothing is sent twice', async () => {
    fetchFn.mockImplementation(noNetwork)
    await expect(api.seeker('t')).rejects.toMatchObject({ status: 0 })
    expect(fetchFn).toHaveBeenCalledTimes(1)
  })

  it('an answer of the server, good or bad, is never asked for again', async () => {
    fetchFn.mockImplementation(async () => Response.json({ error: 'no' }, { status: 401 }))
    app.turn('background')
    app.turn('active')
    await expect(api.seeker('t')).rejects.toMatchObject({ status: 401 })
    expect(fetchFn).toHaveBeenCalledTimes(1)
  })
})
