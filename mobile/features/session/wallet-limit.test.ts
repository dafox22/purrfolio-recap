import { describe, expect, it } from 'vitest'
import { AppConfig } from '@/constants/app-config'
import { MAX_WALLETS, walletLimit } from '@/features/session/session-provider'

describe('how many wallets the list may hold (UI check T2)', () => {
  it('ten with a Seeker Genesis Token, or when the server did not say', () => {
    expect(walletLimit(true, [])).toBe(MAX_WALLETS)
    expect(walletLimit(null, ['a'])).toBe(MAX_WALLETS)
  })

  it('the signed in wallet and one more without it, the example wallet on top', () => {
    expect(walletLimit(false, [])).toBe(2)
    expect(walletLimit(false, ['mine'])).toBe(2)
    expect(walletLimit(false, [AppConfig.exampleWallet])).toBe(3)
    expect(walletLimit(false, [AppConfig.exampleWallet, 'mine'])).toBe(3)
  })
})
