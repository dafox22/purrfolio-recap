import { useLocalSearchParams, useRouter } from 'expo-router'
import { Linking, Text } from 'react-native'
import { PrimaryButton } from '@/components/recap/buttons'
import { GateScreen, gateStyles } from '@/components/recap/gate-screen'
import { shortAddress, useSession } from '@/features/session/session-provider'

// Shown when a wallet breaks a bot rule: 12,000 trade rows in one 30 day window or 25,000 in the
// year (Foxy, 9 Dec). The rules live on the server, in backend/src/trades.ts.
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
        <Mistake />
      </GateScreen>
    )
  }
  return (
    <GateScreen voice="beep boop" title="This wallet trades" titleGold="like a bot.">
      <Text style={gateStyles.text}>Mittens only sniffs humans. Try another wallet.</Text>
      <Mistake />
    </GateScreen>
  )
}

// Foxy, 9 Dec: whoever thinks the bot answer is wrong can reach us on X.
function Mistake() {
  return (
    <Text style={gateStyles.note}>
      Think this is a mistake? Tell us on X:{' '}
      <Text accessibilityRole="link" style={gateStyles.link} onPress={() => Linking.openURL('https://x.com/purrfolioapp')}>
        @purrfolioapp
      </Text>
    </Text>
  )
}
