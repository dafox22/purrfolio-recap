// Stands in for mobile/features/recap/seal.ts. A seal needs the wallet's signature, and nothing is
// connected or signed on the website, so the goal is only set.
import type { Sealed, SealError, SealPhase } from '../../../mobile/features/recap/seal-flow'
export type { Sealed, SealError, SealPhase }

export const explorerUrl = (signature: string) => `https://explorer.solana.com/tx/${signature}`
export const useSealInfo = () => undefined

const OFF = {
  enabled: false as boolean | undefined,
  sealed: null as Sealed | null,
  phase: 'idle' as SealPhase,
  error: null as SealError | null,
  seal: async (_goal: string) => false,
  recheck: () => {},
  clearError: () => {},
}
export const useSeal = () => OFF
