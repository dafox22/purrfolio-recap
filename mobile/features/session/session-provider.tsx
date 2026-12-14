import AsyncStorage from '@react-native-async-storage/async-storage'
import { isAddress } from '@solana/kit'
import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { AppConfig } from '@/constants/app-config'
import { forgetSavedStory } from '@/features/recap/saved-story'
import { api } from '@/utils/api'

// Who is signed in and which wallets go into the recap.
// The signed in wallet proved itself with a signature that our server checked.
// Extra wallets are pasted addresses: public data, no signature.

export const MAX_WALLETS = 10
// Without a Seeker Genesis Token the server lets a wallet add one wallet (backend
// OWNER_MAX_ADDED_WALLETS_NO_SEEKER), and the example wallet is not counted (UI check T2, 14 Dec).
const NO_SEEKER_ADDED = 1

// How many wallets the list may hold, the signed in one included. seeker: what the server said
// at sign in, null when it did not say (older server, a node that failed): the list then allows
// ten and the server decides.
export function walletLimit(seeker: boolean | null, extraWallets: string[]): number {
  if (seeker !== false) return MAX_WALLETS
  return 1 + NO_SEEKER_ADDED + (extraWallets.includes(AppConfig.exampleWallet) ? 1 : 0)
}
const STORAGE_KEY = 'recap-session-v1'

interface Stored {
  token: string | null
  expiresAt: number
  address: string | null
  name: string | null
  extraWallets: string[]
  // True when the signed in wallet is left out of the recap (it trades like a bot).
  mainSkipped: boolean
  // Whether the signed in wallet holds a Seeker Genesis Token, as the server said at sign in.
  seeker: boolean | null
}

const EMPTY: Stored = { token: null, expiresAt: 0, address: null, name: null, extraWallets: [], mainSkipped: false, seeker: null }

export type AddResult = 'added' | 'invalid' | 'repeated' | 'full'

interface SessionValue {
  ready: boolean
  signedIn: boolean
  token: string | null
  address: string | null
  // The name the wallet sent at authorization, like "alice.skr". Null when it sent none.
  name: string | null
  extraWallets: string[]
  mainSkipped: boolean
  // The wallets that go into the recap: the signed in wallet first, then the pasted ones.
  wallets: string[]
  walletCount: number
  // How many wallets the list may hold (walletLimit).
  maxWallets: number
  // The example wallet is on the list: the recap is not only the user's own trades.
  hasExample: boolean
  signIn: () => Promise<void>
  signOut: () => Promise<void>
  addWallet: (text: string) => AddResult
  removeWallet: (address: string) => void
  // Takes a wallet out of the recap. Works for the signed in wallet too: it stays signed in.
  skipWallet: (address: string) => void
}

const SessionContext = createContext<SessionValue>({} as SessionValue)

export function useSession() {
  return useContext(SessionContext)
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 4)}…${address.slice(-4)}`
}

export function SessionProvider({ children }: PropsWithChildren) {
  const wallet = useSeekerWallet()
  const [stored, setStored] = useState<Stored>(EMPTY)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((text) => {
        if (!text) return
        const saved = { ...EMPTY, ...(JSON.parse(text) as Partial<Stored>) }
        // An expired session keeps the pasted wallets but asks for a new signature.
        setStored(saved.expiresAt > Date.now() ? saved : { ...EMPTY, extraWallets: saved.extraWallets })
      })
      .catch(() => {})
      .finally(() => setReady(true))
  }, [])

  const save = useCallback((next: Stored) => {
    setStored(next)
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {})
  }, [])

  const value = useMemo<SessionValue>(() => {
    const signedIn = Boolean(stored.token && stored.address)
    return {
      ready,
      signedIn,
      token: stored.token,
      address: stored.address,
      name: stored.name,
      extraWallets: stored.extraWallets,
      mainSkipped: stored.mainSkipped,
      wallets: stored.address && !stored.mainSkipped ? [stored.address, ...stored.extraWallets] : stored.extraWallets,
      // The wallet you sign in with counts as one, also before you signed in.
      walletCount: (stored.mainSkipped ? 0 : 1) + stored.extraWallets.length,
      maxWallets: walletLimit(stored.seeker, stored.extraWallets),
      hasExample: stored.extraWallets.includes(AppConfig.exampleWallet),
      async signIn() {
        const challenge = await api.challenge()
        // Opens the wallet. The user approves there; we never see a key or a seed phrase.
        const result = await wallet.signIn({
          domain: challenge.domain,
          uri: challenge.uri,
          statement: challenge.statement,
          nonce: challenge.nonce,
          issuedAt: challenge.issuedAt,
        })
        const verified = await api.verify(result)
        const label = (await currentLabel(result.address)) ?? null
        save({
          token: verified.token,
          expiresAt: verified.expiresAt,
          address: verified.address,
          name: label,
          extraWallets: stored.extraWallets.filter((item) => item !== verified.address),
          mainSkipped: false,
          seeker: typeof verified.seeker === 'boolean' ? verified.seeker : null,
        })
      },
      async signOut() {
        await wallet.disconnect().catch(() => {})
        await forgetSavedStory()
        save({ ...EMPTY, extraWallets: stored.extraWallets })
      },
      addWallet(text) {
        const address = text.trim()
        if (!isAddress(address)) return 'invalid'
        if (address === stored.address || stored.extraWallets.includes(address)) return 'repeated'
        const next = [...stored.extraWallets, address]
        if (1 + next.length > walletLimit(stored.seeker, next)) return 'full'
        save({ ...stored, extraWallets: next })
        return 'added'
      },
      removeWallet(address) {
        save({ ...stored, extraWallets: stored.extraWallets.filter((item) => item !== address) })
      },
      skipWallet(address) {
        if (address === stored.address) save({ ...stored, mainSkipped: true })
        else save({ ...stored, extraWallets: stored.extraWallets.filter((item) => item !== address) })
      },
    }
  }, [ready, save, stored, wallet])

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

// The account label from the wallet's authorization. Only a .skr name counts as a name:
// labels like "Wallet 1" or the bare address are not something to greet with.
async function currentLabel(address: string): Promise<string | undefined> {
  const { SeekerConnect } = await import('@solana-mobile/seeker-connect-react-native')
  const authorization = await SeekerConnect.restore().catch(() => null)
  const label = authorization?.accounts.find((account) => account.address === address)?.label?.trim()
  return label && /^[a-z0-9_-]+\.skr$/i.test(label) ? label : undefined
}
