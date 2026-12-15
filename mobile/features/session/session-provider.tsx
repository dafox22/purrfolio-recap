import AsyncStorage from '@react-native-async-storage/async-storage'
import { isAddress } from '@solana/kit'
import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { AppConfig } from '@/constants/app-config'
import { seekerRetryMs } from '@/features/session/seeker-check'
import { forgetSavedStory } from '@/features/recap/saved-story'
import { api, ApiError } from '@/utils/api'

// Who is signed in and which wallets go into the recap.
// The signed in wallet proved itself with a signature that our server checked.
// Extra wallets are pasted addresses: public data, no signature.

export const MAX_WALLETS = 10
// Without a Seeker Genesis Token the server lets a wallet add none (backend
// OWNER_MAX_ADDED_WALLETS_NO_SEEKER; Foxy, 15 Dec, one before), and the example wallet is not
// counted (UI check T2, 14 Dec).
const NO_SEEKER_ADDED = 0

// How many wallets the list may hold, the signed in one included. seeker: what the server said,
// null while it is not known (the node did not answer at sign in). Nothing is added in that time:
// the app shows that it is checking (checkingSeeker below).
export function walletLimit(seeker: boolean | null, extraWallets: string[]): number {
  if (seeker !== false) return MAX_WALLETS
  return 1 + NO_SEEKER_ADDED + (extraWallets.includes(AppConfig.exampleWallet) ? 1 : 0)
}

// The pasted wallets that stay on the list when the server says whether there is a Seeker Genesis
// Token. Without one the server would refuse the recap with them, so only the example wallet stays.
export function walletsToKeep(seeker: boolean | null, extraWallets: string[]): string[] {
  return seeker === false ? extraWallets.filter((item) => item === AppConfig.exampleWallet) : extraWallets
}

// May this wallet go on the list? The example wallet takes no place of its own.
export function hasRoom(seeker: boolean | null, extraWallets: string[], address: string): boolean {
  const next = [...extraWallets, address]
  if (address === AppConfig.exampleWallet) return 1 + next.length <= MAX_WALLETS
  return seeker !== null && 1 + next.length <= walletLimit(seeker, next)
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
  // Whether the signed in wallet holds a Seeker Genesis Token, as the server said. Null: not known yet.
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
  // The server has not said yet whether the signed in wallet holds a Seeker Genesis Token. The
  // app keeps asking, and no wallet can be added until it knows (Foxy, 15 Dec).
  checkingSeeker: boolean
  // The example wallet is in the recap: it is not only the user's own trades, or not theirs at all.
  hasExample: boolean
  // "See an example Recap" (build 13): the recap of the example wallet, looked at without a sign
  // in. Never true for a signed in user, and gone when the app is closed.
  example: boolean
  openExample: () => void
  signIn: () => Promise<void>
  // expired: the server did not take the session any more. The pasted wallets then stay for the
  // next sign in; a sign out by the user takes them off the phone too.
  signOut: (options?: { expired?: boolean }) => Promise<void>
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
  const [exampleOpen, setExampleOpen] = useState(false)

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

  // The server could not say at sign in whether there is a Seeker Genesis Token: ask until it can.
  const asking = ready && stored.address && stored.seeker === null ? stored.token : null
  useEffect(() => {
    if (!asking) return
    let alive = true
    let timer: ReturnType<typeof setTimeout> | undefined
    let tries = 0
    const ask = async () => {
      const seeker = await api.seeker(asking).then((answer) => answer.seeker, (error: unknown) => (error instanceof ApiError && error.status === 401 ? 'signed out' : null))
      // A session the server does not take any more is ended by the loading screen.
      if (!alive || seeker === 'signed out') return
      if (typeof seeker !== 'boolean') {
        timer = setTimeout(ask, seekerRetryMs(tries++))
        return
      }
      setStored((current) => {
        // Signed out or in again meanwhile: the answer is about another session.
        if (current.token !== asking) return current
        const next = { ...current, seeker, extraWallets: walletsToKeep(seeker, current.extraWallets) }
        AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {})
        return next
      })
    }
    ask()
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [asking])

  const value = useMemo<SessionValue>(() => {
    const signedIn = Boolean(stored.token && stored.address)
    const example = exampleOpen && !signedIn
    const walletCount = (stored.mainSkipped ? 0 : 1) + stored.extraWallets.length
    return {
      ready,
      signedIn,
      token: stored.token,
      address: stored.address,
      name: stored.name,
      extraWallets: stored.extraWallets,
      mainSkipped: stored.mainSkipped,
      wallets: example ? [AppConfig.exampleWallet] : stored.address && !stored.mainSkipped ? [stored.address, ...stored.extraWallets] : stored.extraWallets,
      // The wallet you sign in with counts as one, also before you signed in.
      walletCount,
      // A wallet added before 15 Dec stays and still works on the server: "2 of 2", never "2 of 1".
      maxWallets: Math.max(walletCount, walletLimit(stored.seeker, stored.extraWallets)),
      checkingSeeker: signedIn && stored.seeker === null,
      hasExample: example || stored.extraWallets.includes(AppConfig.exampleWallet),
      example,
      openExample: () => setExampleOpen(true),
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
        const seeker = typeof verified.seeker === 'boolean' ? verified.seeker : null
        setExampleOpen(false)
        save({
          token: verified.token,
          expiresAt: verified.expiresAt,
          address: verified.address,
          name: label,
          extraWallets: walletsToKeep(seeker, stored.extraWallets.filter((item) => item !== verified.address)),
          mainSkipped: false,
          seeker,
        })
      },
      async signOut(options) {
        await wallet.disconnect().catch(() => {})
        await forgetSavedStory()
        save({ ...EMPTY, extraWallets: options?.expired ? stored.extraWallets : [] })
      },
      addWallet(text) {
        const address = text.trim()
        if (!isAddress(address)) return 'invalid'
        if (address === stored.address || stored.extraWallets.includes(address)) return 'repeated'
        if (!hasRoom(stored.seeker, stored.extraWallets, address)) return 'full'
        save({ ...stored, extraWallets: [...stored.extraWallets, address] })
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
  }, [exampleOpen, ready, save, stored, wallet])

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
