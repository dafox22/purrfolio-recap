import { describe, expect, it } from 'vitest'
import { AppConfig } from '@/constants/app-config'
import { seekerRetryMs } from '@/features/session/seeker-check'
import { hasRoom, MAX_WALLETS, walletLimit, walletsToKeep } from '@/features/session/session-provider'

const EXAMPLE = AppConfig.exampleWallet

describe('how many wallets the list may hold (Foxy, 15 Dec)', () => {
  it('ten with a Seeker Genesis Token', () => {
    expect(walletLimit(true, [])).toBe(MAX_WALLETS)
    const eight = Array.from({ length: 8 }, (_, i) => `w${i}`)
    expect(hasRoom(true, eight, 'ninth')).toBe(true)
    expect(hasRoom(true, [...eight, 'ninth'], 'tenth')).toBe(false)
  })

  it('only the signed in wallet without it, the example wallet on top', () => {
    expect(walletLimit(false, [])).toBe(1)
    expect(walletLimit(false, [EXAMPLE])).toBe(2)
    expect(hasRoom(false, [], 'mine')).toBe(false)
    expect(hasRoom(false, [EXAMPLE], 'mine')).toBe(false)
    expect(hasRoom(false, [], EXAMPLE)).toBe(true)
    // A wallet added under the old rule does not stand in the way of the example.
    expect(hasRoom(false, ['before'], EXAMPLE)).toBe(true)
  })

  it('nothing is added while the server does not know, but the example wallet', () => {
    expect(hasRoom(null, [], 'mine')).toBe(false)
    expect(hasRoom(null, [], EXAMPLE)).toBe(true)
  })

  it('a wallet without the token keeps only the example wallet on the list', () => {
    expect(walletsToKeep(false, ['a', EXAMPLE, 'b'])).toEqual([EXAMPLE])
    expect(walletsToKeep(true, ['a', EXAMPLE])).toEqual(['a', EXAMPLE])
    expect(walletsToKeep(null, ['a', EXAMPLE])).toEqual(['a', EXAMPLE])
  })

  it('asks again soon at first, then once in 30 s', () => {
    expect([0, 1, 2, 3, 50].map(seekerRetryMs)).toEqual([2_000, 5_000, 15_000, 30_000, 30_000])
  })
})
