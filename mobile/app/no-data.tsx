import { useLocalSearchParams, useRouter } from 'expo-router'
import { useRef } from 'react'
import { Text } from 'react-native'
import { PrimaryButton } from '@/components/recap/buttons'
import { GateScreen, gateStyles } from '@/components/recap/gate-screen'
import { AppConfig } from '@/constants/app-config'
import { gateText } from '@/features/recap/story-texts'
import { useSession } from '@/features/session/session-provider'

// "Not much data" (board F02_Empty): under 10 trades or under 5 active days in 2026,
// counted over all wallets together. No recap, and never fake or demo data.
// The text says what counts as a trade and up to which day the wallets were read (`readAt`, ms,
// from the loading screen): a wallet is read once in the year, so later trades are not in.
// "Try a real example wallet" (14 Dec) adds AppConfig.exampleWallet, a real wallet picked at random,
// so whoever signs in with an empty wallet (a judge with the Fake Wallet) still sees a recap. The
// small line under it says it is a random pick. Not offered once that wallet is on the list.
export default function NoData() {
  const router = useRouter()
  const session = useSession()
  const { readAt } = useLocalSearchParams<{ readAt?: string }>()
  const added = useRef(false)
  const hasExample = session.extraWallets.includes(AppConfig.exampleWallet)

  function tryExample() {
    if (added.current) return
    added.current = true
    const result = session.addWallet(AppConfig.exampleWallet)
    router.replace(result === 'full' ? '/wallets' : '/loading')
  }

  return (
    <GateScreen
      voice="a quiet year so far"
      title="Not much data for"
      titleGold={session.walletCount > 1 ? 'these wallets.' : 'this wallet.'}
      text={gateText(readAt ? Number(readAt) : null)}
      actions={
        hasExample ? undefined : (
          <>
            <PrimaryButton label="Try a real example wallet" onPress={tryExample} />
            <Text style={[gateStyles.note, { marginTop: 0, marginBottom: 6, textAlign: 'center' }]}>
              A random Solana wallet with real trades. Not a recommendation.
            </Text>
          </>
        )
      }
    />
  )
}
