import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { PermissionsAndroid, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, withDelay, withTiming } from 'react-native-reanimated'
import { MittensSniff } from '@/components/recap/mittens-sniff'
import { Fade } from '@/components/recap/motion'
import { Attribution, RecapScreen } from '@/components/recap/screen'
import { colors, fonts } from '@/constants/theme'
import { QUICK_FADE_MS, setScene, tuckPill } from '@/features/music/music'
import { useRecapJob } from '@/features/recap/use-recap-job'
import { useSession } from '@/features/session/session-provider'

// Loading after sign in (board F02_Load) and its slow state (board V02_LoadSlow). When the recap
// is ready Mittens sits down and says so, then the screen fades and lifts away and the intro comes
// (Foxy, 10 Dec).

const LINES = [
  'Sniffing through your bags…',
  'Checking your picks…',
  'Licking the red candles clean…',
  'Knocking your bags off the table…',
  'Reading your trades…',
  'Almost there.',
]
const LINE_MS = 2000
// A line goes first, then the next one comes: two lines are never read through each other.
const LINE_OUT_MS = 180
const LINE_IN_MS = 380
const READY_LINE = "Sniffed through everything. It's ready."
// How long the ready line stays, and how long the screen takes to lift away.
const READY_SHOWN_MS = 1500
const LEAVE_MS = 520
const leaveFrames = { from: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] }, to: { opacity: 0, transform: [{ translateY: -48 }, { scale: 1.08 }] } }
const NOTIFICATIONS = 'android.permission.POST_NOTIFICATIONS'
// The loading screen stays at least this long before the ready line, also when the recap is
// already there (Foxy, 10 Dec: 5.75 s; before it was one loop of the 16 frames, 4.8 s).
const MIN_SHOWN_MS = 5750
// Push is cut for now (Foxy, 9 Dec). Set to true when the server can send one: the slow state then
// offers "Turn on notifications" again. Its text must then promise the notification again too.
const PUSH_ENABLED = false

export default function Loading() {
  const router = useRouter()
  const session = useSession()
  // In development the states can be looked at alone: /loading?preview=normal, slow or ready.
  const { preview } = useLocalSearchParams<{ preview?: string }>()
  const previewing = __DEV__ && Boolean(preview)
  const job = useRecapJob(session.token, session.wallets, session.ready && session.signedIn && !previewing && session.wallets.length > 0)
  const slow = previewing ? preview === 'slow' : job.slow
  const still = useReducedMotion()

  // Mittens sniffs for at least MIN_SHOWN_MS, also when the data is ready earlier.
  const [loopDone, setLoopDone] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setLoopDone(true), MIN_SHOWN_MS)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (previewing || !session.ready) return
    if (!session.signedIn || job.signedOut) {
      if (job.signedOut) session.signOut()
      // Back to the opener that is under this screen, not a second one on top of it.
      router.dismissTo('/')
      return
    }
    // Without a wallet there is nothing to load.
    if (session.wallets.length === 0) {
      router.replace('/wallets')
      return
    }
    // 'ready' leaves in its own time, below.
    if (!loopDone) return
    if (job.outcome === 'not_enough_data') router.replace('/no-data')
    else if (job.outcome === 'bot') router.replace({ pathname: '/bot', params: job.botWallet ? { wallet: job.botWallet } : {} })
  }, [job.botWallet, job.outcome, job.signedOut, loopDone, previewing, router, session])

  // The recap is ready: the ready line stays for a moment, then the screen lifts away.
  const ready = loopDone && (previewing ? preview === 'ready' : session.ready && session.signedIn && !job.signedOut && job.outcome === 'ready')
  const [leaving, setLeaving] = useState(false)
  // The song of the recap starts with the ready line (Foxy, 10 Dec), not only on the intro.
  useEffect(() => {
    if (ready) setScene('story', QUICK_FADE_MS)
  }, [ready])
  useEffect(() => {
    if (!ready) return
    const lift = setTimeout(() => {
      setLeaving(true)
      // The pill with the name of the song goes with the screen, so it does not cover the intro.
      tuckPill()
    }, READY_SHOWN_MS)
    const go = previewing ? null : setTimeout(() => router.replace('/recap'), READY_SHOWN_MS + (still ? 0 : LEAVE_MS))
    return () => {
      clearTimeout(lift)
      if (go) clearTimeout(go)
    }
  }, [previewing, ready, router, still])

  return (
    <RecapScreen>
      <Animated.View
        style={[styles.middle, leaving && !still && { animationName: leaveFrames, animationDuration: `${LEAVE_MS}ms`, animationTimingFunction: 'ease-in', animationFillMode: 'both' }]}
      >
        <MittensSniff done={ready} />
        {slow && !ready ? <Slow /> : <Normal retrying={job.retrying} done={ready} />}
      </Animated.View>
      <Attribution />
    </RecapScreen>
  )
}

function Normal({ retrying, done }: { retrying: boolean; done: boolean }) {
  const still = useReducedMotion()
  const [index, setIndex] = useState(0)
  // The hint goes when the ready line comes.
  const hintStyle = useAnimatedStyle(() => ({ opacity: withTiming(done ? 0 : 1, { duration: still ? 0 : 300 }) }))
  useEffect(() => {
    if (done) return
    const timer = setInterval(() => setIndex((current) => (current + 1) % LINES.length), LINE_MS)
    return () => clearInterval(timer)
  }, [done])
  return (
    <>
      <View style={styles.lines}>
        {LINES.map((line, position) => (
          <Line key={line} text={line} shown={!done && position === index} />
        ))}
        <Line text={READY_LINE} shown={done} />
      </View>
      <View style={styles.dots}>
        {LINES.map((line, position) => (
          <View key={line} style={[styles.dot, { backgroundColor: done || position <= index ? colors.milk : 'rgba(255,248,231,0.25)' }]} />
        ))}
      </View>
      <Animated.View style={hintStyle}>
        <Fade delay={1200}>
          <Text style={styles.hint}>
            {retrying ? 'Something went wrong on our side.\nTrying again…' : 'Big wallets take a little longer.\nThanks for waiting.'}
          </Text>
        </Fade>
      </Animated.View>
    </>
  )
}

function Line({ text, shown }: { text: string; shown: boolean }) {
  const still = useReducedMotion()
  const style = useAnimatedStyle(() => {
    if (still) return { opacity: shown ? 1 : 0, transform: [{ translateY: 0 }] }
    if (!shown) return { opacity: withTiming(0, { duration: LINE_OUT_MS }), transform: [{ translateY: withTiming(10, { duration: LINE_OUT_MS }) }] }
    return {
      opacity: withDelay(LINE_OUT_MS, withTiming(1, { duration: LINE_IN_MS })),
      transform: [{ translateY: withDelay(LINE_OUT_MS, withTiming(0, { duration: LINE_IN_MS })) }],
    }
  })
  return (
    <Animated.Text accessibilityElementsHidden={!shown} style={[styles.line, styles.lineStacked, style]}>
      {text}
    </Animated.Text>
  )
}

function Slow() {
  const [granted, setGranted] = useState(true)
  useEffect(() => {
    if (!PUSH_ENABLED || Platform.OS !== 'android' || Platform.Version < 33) return
    PermissionsAndroid.check(NOTIFICATIONS).then(setGranted).catch(() => {})
  }, [])
  async function ask() {
    const answer = await PermissionsAndroid.request(NOTIFICATIONS).catch(() => null)
    if (answer === PermissionsAndroid.RESULTS.GRANTED) setGranted(true)
  }
  return (
    <>
      <Fade>
        <Text style={[styles.line, { marginTop: 40 }]}>This is taking longer than we expected.</Text>
      </Fade>
      <Fade delay={300}>
        <Text style={styles.slowText}>
          Lots of people are opening their Recap right now. You are in the queue, so you can close the app and come back later. Your Recap
          will wait for you.
        </Text>
      </Fade>
      {!PUSH_ENABLED || granted ? null : (
        <Fade delay={500}>
          <Pressable accessibilityRole="button" onPress={ask} style={({ pressed }) => [styles.notify, pressed && { opacity: 0.6 }]}>
            <Text style={styles.notifyText}>Turn on notifications</Text>
          </Pressable>
        </Fade>
      )}
    </>
  )
}

const styles = StyleSheet.create({
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  lines: { alignSelf: 'stretch', height: 92, marginTop: 40 },
  line: { fontFamily: fonts.serif, fontSize: 34, lineHeight: 36, color: colors.gold, textAlign: 'center' },
  lineStacked: { position: 'absolute', left: 0, right: 0, top: 0 },
  dots: { flexDirection: 'row', gap: 8, marginTop: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  hint: { marginTop: 22, maxWidth: 250, textAlign: 'center', fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.quiet },
  slowText: { marginTop: 18, maxWidth: 290, textAlign: 'center', fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.muted },
  notify: {
    marginTop: 24,
    height: 48,
    paddingHorizontal: 22,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifyText: { fontFamily: fonts.bold, fontSize: 14, color: colors.milk },
})
