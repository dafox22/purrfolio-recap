import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useEffect } from 'react'
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { ArrowIcon, PrimaryButton } from '@/components/recap/buttons'
import { HeroText } from '@/components/recap/hero-text'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { Attribution, RecapScreen, useLeave, useScale } from '@/components/recap/screen'
import { SolLine } from '@/components/recap/sol-line'
import { colors, fonts } from '@/constants/theme'
import { peekResumeStep } from '@/features/recap/saved-story'
import { SOL_KEY, useStory } from '@/features/recap/use-story'
import { shortAddress, useSession } from '@/features/session/session-provider'
import { api } from '@/utils/api'

// Intro (board F02_Intro): the greeting, the headline, the $SOL line of the year and Start.
export default function Recap() {
  const router = useRouter()
  const session = useSession()
  const scale = useScale()
  const { width } = useWindowDimensions()
  const token = session.token
  const story = useStory()
  const { leaving, leave } = useLeave()

  useEffect(() => {
    if (session.ready && !session.signedIn && !session.example) router.replace('/')
  }, [router, session.example, session.ready, session.signedIn])

  // Real Coingecko data or nothing: when the line cannot be loaded, its place stays empty.
  // The example Recap brings the line with it (use-recap-job.ts).
  const sol = useQuery({
    queryKey: SOL_KEY,
    queryFn: () => api.solYear(token!),
    enabled: Boolean(token),
    staleTime: 60 * 60 * 1000,
    retry: 2,
  })

  const greeted = session.example ? session.wallets[0] : session.address
  if (!greeted) return <RecapScreen />
  return (
    <RecapScreen leaving={leaving}>
      <Fade delay={50} style={{ marginTop: 24 }}>
        {/* The name the wallet sent, like "alice.skr". No name: the short address. */}
        <Text style={styles.greeting}>gm, {(session.example ? null : session.name) ?? shortAddress(greeted)}</Text>
        {/* The recap counts the example wallet's trades too (UI check L6, 14 Dec). */}
        {session.hasExample ? (
          <Text style={styles.example}>{session.example ? 'An example: a random real wallet. Not advice.' : 'With the example wallet: not only your own trades.'}</Text>
        ) : null}
      </Fade>
      <Voice text="2026 was a rollercoaster" delay={250} style={{ marginTop: 10 }} />
      <Rise delay={400} style={{ marginTop: 12, marginLeft: -4 }}>
        <HeroText size={82 * scale} leading={0.88} parts={[{ text: 'But you made it ' }, { text: 'through.', color: colors.gold }]} />
      </Rise>
      <View style={{ marginTop: 'auto', marginHorizontal: -24, height: 210 }}>{sol.data ? <SolLine data={sol.data} width={width} /> : null}</View>
      {/* Start needs the story the loading screen brought. Without it the button keeps its place. */}
      <Fade delay={900} style={{ marginTop: 28, height: 58 }}>
        {story ? <PrimaryButton label={peekResumeStep() > 0 ? 'Continue' : 'Start'} iconAfter={<ArrowIcon />} onPress={() => leave(() => router.push('/story'))} /> : null}
      </Fade>
      <Fade delay={1000} style={{ marginTop: 14, alignItems: 'center' }}>
        <Attribution />
      </Fade>
    </RecapScreen>
  )
}

const styles = StyleSheet.create({
  greeting: { fontFamily: fonts.bold, fontSize: 18, letterSpacing: -0.18, color: colors.milk },
  example: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.quiet, marginTop: 4 },
})
