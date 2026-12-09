import { GateScreen } from '@/components/recap/gate-screen'

// Shown when a wallet fills 50 pages of trades (15,000 rows) in one 30 day window (Foxy, 9 Dec).
// Same style as "Not much data". No recap for this wallet set.
export default function Bot() {
  return (
    <GateScreen
      voice="beep boop"
      title="This wallet trades"
      titleGold="like a bot."
      text="Mittens only sniffs humans. Try another wallet."
    />
  )
}
