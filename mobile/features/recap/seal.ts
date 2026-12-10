import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { runSeal, settle, type OpenSeal, type Sealed, type SealError, type SealPhase } from '@/features/recap/seal-flow'
import { getStoryJob } from '@/features/recap/use-story'
import { useSession } from '@/features/session/session-provider'
import { api, fromBase64 } from '@/utils/api'

// "Seal it onchain" (build notes, section 8): the goal is written on Solana as a note (a Memo)
// that the signed in wallet signs. Our backend builds the transaction and pays its fee; the app
// only passes it to the wallet and then asks the backend whether it landed. The app never
// decides that a goal is sealed: the backend looks on Solana itself. The steps themselves are in
// seal-flow.ts; this hook ties them to the session, the wallet and the screen.

export type { Sealed, SealError, SealPhase }

interface SealInfo {
  // False when the server has no fee payer: the goal screen then stays as it was before.
  enabled: boolean
  promise: Sealed | null
}

const OFF: SealInfo = { enabled: false, promise: null }
const sealKey = (address: string | null) => ['recap-seal', address]

// The link to the transaction in the Solana explorer.
export const explorerUrl = (signature: string) => `https://explorer.solana.com/tx/${signature}`

// Can the server seal, and the goal this wallet sealed before, if any. A wallet seals once.
// The story asks early, so the end screen knows at once.
export function useSealInfo() {
  const { token, address } = useSession()
  return useQuery({
    queryKey: sealKey(address),
    // A server from before this feature answers 404: sealing is off then.
    queryFn: () => api.sealInfo(token!).catch(() => OFF),
    enabled: Boolean(token && address),
    staleTime: 5 * 60_000,
  }).data
}

export function useSeal() {
  const session = useSession()
  const wallet = useSeekerWallet()
  const client = useQueryClient()
  const { token, address } = session
  const data = useSealInfo()
  const [phase, setPhase] = useState<SealPhase>('idle')
  const [error, setError] = useState<SealError | null>(null)
  // A transaction that went to the wallet and whose end is not known yet.
  const open = useRef<OpenSeal | null>(null)

  const keep = (sealed: Sealed) => client.setQueryData<SealInfo>(sealKey(address), { enabled: true, promise: sealed })

  // Seals the goal. True when it is sealed: the screen may go on.
  async function seal(goal: string): Promise<boolean> {
    if (phase !== 'idle' || !token) return false
    // The same goal is sealed already: nothing to send, nothing to pay.
    if (data?.promise?.goal === goal) return true
    setError(null)
    setPhase('wallet')
    const end = await runSeal({
      goal,
      before: open.current,
      prepare: (text) => api.sealPrepare(token, text, getStoryJob()),
      confirm: (ticket) => api.sealConfirm(token, ticket),
      // Opens the wallet. It shows the transaction, adds its signature and sends it. The bytes
      // go in exactly as the backend made them: our fee payer has signed them.
      send: (transaction) => wallet.sendPrepared(fromBase64(transaction)),
      onSealing: () => setPhase('sealing'),
    })
    open.current = end.open
    if (end.sealed) keep(end.sealed)
    // Sealed before, from another phone or a moment ago: read the promise, the screen shows it.
    else if (end.error === 'taken') client.invalidateQueries({ queryKey: sealKey(address) }).catch(() => {})
    else setError(end.error)
    setPhase('idle')
    return Boolean(end.sealed)
  }

  // One more look at a transaction whose end is not known, without making anyone wait.
  function recheck() {
    const before = open.current
    if (!before || !token) return
    settle((ticket) => api.sealConfirm(token, ticket), before.ticket, 0)
      .then((end) => {
        if (end.status !== 'sealed') return
        open.current = null
        keep({ goal: before.goal, signature: end.signature })
      })
      .catch(() => {})
  }

  return {
    // `undefined` while the server has not answered yet.
    enabled: data?.enabled,
    sealed: data?.promise ?? null,
    phase,
    error,
    seal,
    recheck,
    clearError: () => setError(null),
  }
}
