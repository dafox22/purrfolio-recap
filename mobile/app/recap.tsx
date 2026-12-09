import { useRouter } from 'expo-router'
import { useEffect } from 'react'
import { StyleSheet, Text } from 'react-native'
import { HeroText } from '@/components/recap/hero-text'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { Attribution, RecapScreen, useScale } from '@/components/recap/screen'
import { colors, fonts } from '@/constants/theme'
import { shortAddress, useSession } from '@/features/session/session-provider'

// Intro (board F02_Intro). So far only the greeting and the headline: the $SOL line of the year
// and the story screens after it come with the next milestones.
export default function Recap() {
  const router = useRouter()
  const session = useSession()
  const scale = useScale()

  useEffect(() => {
    if (session.ready && !session.signedIn) router.replace('/')
  }, [router, session.ready, session.signedIn])

  if (!session.address) return <RecapScreen />
  return (
    <RecapScreen>
      <Fade delay={50} style={{ marginTop: 24 }}>
        {/* The name the wallet sent, like "alice.skr". No name: the short address. */}
        <Text style={styles.greeting}>gm, {session.name ?? shortAddress(session.address)}</Text>
      </Fade>
      <Voice text="2026 was a rollercoaster" delay={250} style={{ marginTop: 10 }} />
      <Rise delay={400} style={{ marginTop: 12, marginLeft: -4 }}>
        <HeroText size={82 * scale} leading={0.88} parts={[{ text: 'But you made it ' }, { text: 'through.', color: colors.gold }]} />
      </Rise>
      <Fade style={{ marginTop: 'auto' }}>
        <Attribution />
      </Fade>
    </RecapScreen>
  )
}

const styles = StyleSheet.create({
  greeting: { fontFamily: fonts.bold, fontSize: 18, letterSpacing: -0.18, color: colors.milk },
})
