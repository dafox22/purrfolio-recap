import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useEffect } from 'react'
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { HeroText } from '@/components/recap/hero-text'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { Attribution, RecapScreen, useScale } from '@/components/recap/screen'
import { SolLine } from '@/components/recap/sol-line'
import { colors, fonts } from '@/constants/theme'
import { shortAddress, useSession } from '@/features/session/session-provider'
import { api } from '@/utils/api'

// Intro (board F02_Intro): the greeting, the headline and the $SOL line of the year.
// The Start button and the story screens after it come with the next milestone.
export default function Recap() {
  const router = useRouter()
  const session = useSession()
  const scale = useScale()
  const { width } = useWindowDimensions()
  const token = session.token

  useEffect(() => {
    if (session.ready && !session.signedIn) router.replace('/')
  }, [router, session.ready, session.signedIn])

  // Real Coingecko data or nothing: when the line cannot be loaded, its place stays empty.
  const sol = useQuery({
    queryKey: ['sol-year'],
    queryFn: () => api.solYear(token!),
    enabled: Boolean(token),
    staleTime: 60 * 60 * 1000,
    retry: 2,
  })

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
      <View style={{ marginTop: 'auto', marginHorizontal: -24, height: 210 }}>{sol.data ? <SolLine data={sol.data} width={width} /> : null}</View>
      <Fade delay={1000} style={{ marginTop: 14, alignItems: 'center' }}>
        <Attribution />
      </Fade>
    </RecapScreen>
  )
}

const styles = StyleSheet.create({
  greeting: { fontFamily: fonts.bold, fontSize: 18, letterSpacing: -0.18, color: colors.milk },
})
