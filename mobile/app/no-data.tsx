import { GateScreen } from '@/components/recap/gate-screen'
import { useSession } from '@/features/session/session-provider'

// "Not much data" (board F02_Empty): under 10 trades or under 5 active days in 2026,
// counted over all wallets together. No recap, and never fake or demo data.
export default function NoData() {
  const { walletCount } = useSession()
  return (
    <GateScreen
      voice="a quiet year so far"
      title="Not much data for"
      titleGold={walletCount > 1 ? 'these wallets.' : 'this wallet.'}
      text={'A recap needs at least 10 trades on 5 different days in 2026.\n\nDid you use another wallet this year?\n\nAdd it and we count them together.'}
    />
  )
}
