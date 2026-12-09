import { useLocalSearchParams, useRouter } from 'expo-router'
import { Text } from 'react-native'
import { PrimaryButton } from '@/components/recap/buttons'
import { GateScreen, gateStyles } from '@/components/recap/gate-screen'
import { shortAddress, useSession } from '@/features/session/session-provider'

// Shown when a wallet fills 50 pages of trades (15,000 rows) in one 30 day window (Foxy, 9 Dec).
// Same style as "Not much data".
// One wallet: no recap. Several wallets: the bot can be removed and the others still get a recap.
export default function Bot() {
  const router = useRouter()
  const session = useSession()
  const { wallet } = useLocalSearchParams<{ wallet?: string }>()

  if (wallet && session.wallets.length > 1 && session.wallets.includes(wallet)) {
    return (
      <GateScreen
        voice="beep boop"
        title="One of your wallets trades"
        titleGold="like a bot."
        heroSize={64}
        actions={
          <PrimaryButton
            label="Remove it and continue"
            onPress={() => {
              session.skipWallet(wallet)
              router.replace('/loading')
            }}
          />
        }
      >
        <Text style={gateStyles.strong}>{shortAddress(wallet)}</Text>
        <Text style={gateStyles.text}>Mittens only sniffs humans.</Text>
      </GateScreen>
    )
  }
  return (
    <GateScreen voice="beep boop" title="This wallet trades" titleGold="like a bot." text="Mittens only sniffs humans. Try another wallet." />
  )
}
