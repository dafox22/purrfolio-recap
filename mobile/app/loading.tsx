import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { PermissionsAndroid, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, withDelay, withTiming } from 'react-native-reanimated'
import { MittensSniff } from '@/components/recap/mittens-sniff'
import { Fade } from '@/components/recap/motion'
import { QueuePill } from '@/components/recap/queue-pill'
import { Attribution, RecapScreen } from '@/components/recap/screen'
import { colors, fonts } from '@/constants/theme'
import { QUICK_FADE_MS, setScene } from '@/features/music/music'
import { useRecapJob, type Refused as RefusedReason } from '@/features/recap/use-recap-job'
import { useSession } from '@/features/session/session-provider'

// Loading after sign in (board F02_Load) and its slow state (board V02_LoadSlow). When the recap
// is ready Mittens sits down and says so, then the screen fades and lifts away and the intro comes
// (Foxy, 10 Dec).
// A recap that is not ready after 5 s gets a pill under the progress dots: the place in line and
// the time waited so far (Foxy, 10 Dec). The pill stays on the slow state and keeps counting.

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
// The app does not declare the notification permission while push is cut (app.json blocks it):
// take it out of "blockedPermissions" and put it into "permissions" there when push comes back.
const PUSH_ENABLED = false
// The pill with the place in line comes when the recap is not ready after this long.
const PILL_AFTER_S = 5
// The room of the hint under the dots. The pill and the hint are laid over it, so nothing
// above them moves when the pill comes.
const HINT_ROOM = 60
const HINTS = {
  first: 'Big wallets take a little longer.\nThanks for waiting.',
  retrying: 'Something went wrong on our side.\nTrying again…',
  line: 'Lots of people are opening their Recap right now.',
  turn: 'Almost there. Thanks for waiting.',
}

// When the server would not start the recap (its stops for Coingecko credits). Wording by
// Claude, 10 Dec, not confirmed by Foxy.
const REFUSED: Record<RefusedReason, { title: string; text: string }> = {
  busy: { title: 'Mittens needs a nap.', text: 'Too many Recaps were opened today. Please come back tomorrow.' },
  daily: { title: 'That is enough for today.', text: 'This wallet made its Recaps for today. Please come back tomorrow.' },
  wallets: { title: 'That is too many wallets.', text: 'One wallet can add ten different wallets in total. Remove the new ones and try again.' },
}

export default function Loading() {
  const router = useRouter()
  const session = useSession()
  // In development the states can be looked at alone: /loading?preview=normal, slow or ready.
  // With ?ahead=7 a preview also shows that place in line; without it the place is not known.
  const { preview, ahead: previewAhead } = useLocalSearchParams<{ preview?: string; ahead?: string }>()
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

  // The whole seconds since this screen came, which is right after the tap that asked for the recap.
  const [waited, setWaited] = useState(0)
  useEffect(() => {
    const began = Date.now()
    const timer = setInterval(() => setWaited(Math.floor((Date.now() - began) / 1000)), 250)
    return () => clearInterval(timer)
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
    const lift = setTimeout(() => setLeaving(true), READY_SHOWN_MS)
    const go = previewing ? null : setTimeout(() => router.replace('/recap'), READY_SHOWN_MS + (still ? 0 : LEAVE_MS))
    return () => {
      clearTimeout(lift)
      if (go) clearTimeout(go)
    }
  }, [previewing, ready, router, still])

  // The pill: there from 5 s on while the server has no answer about the recap. When the answer
  // comes it fades away.
  // The server's stop, or its preview: /loading?preview=busy, daily or wallets.
  const refused: RefusedReason | null = previewing ? (preview === 'busy' || preview === 'daily' || preview === 'wallets' ? preview : null) : job.refused
  const waiting = previewing ? preview !== 'ready' : job.outcome === null
  const ahead = previewing ? (previewAhead && /^\d+$/.test(previewAhead) ? Number(previewAhead) : null) : job.ahead
  // The second at which the answer came. An answer from before the pill was due means no pill at all.
  const [answeredAt, setAnsweredAt] = useState<number | null>(null)
  if (!waiting && answeredAt === null) setAnsweredAt(waited)
  const pill = waited >= PILL_AFTER_S && (answeredAt === null || answeredAt >= PILL_AFTER_S) ? { ahead, waited, gone: !waiting } : null

  return (
    <RecapScreen>
      <Animated.View
        style={[styles.middle, leaving && !still && { animationName: leaveFrames, animationDuration: `${LEAVE_MS}ms`, animationTimingFunction: 'ease-in', animationFillMode: 'both' }]}
      >
        <MittensSniff done={ready} />
        {refused ? (
          <RefusedNote reason={refused} onBack={() => router.replace('/')} />
        ) : slow && !ready ? (
          <Slow pill={pill} />
        ) : (
          <Normal retrying={job.retrying} done={ready} pill={pill} />
        )}
      </Animated.View>
      <Attribution />
    </RecapScreen>
  )
}

type Pill = { ahead: number | null; waited: number; gone: boolean } | null

function Normal({ retrying, done, pill }: { retrying: boolean; done: boolean; pill: Pill }) {
  const still = useReducedMotion()
  const [index, setIndex] = useState(0)
  // The hint goes when the ready line comes.
  const hintStyle = useAnimatedStyle(() => ({ opacity: withTiming(done ? 0 : 1, { duration: still ? 0 : 300 }) }))
  useEffect(() => {
    if (done) return
    const timer = setInterval(() => setIndex((current) => (current + 1) % LINES.length), LINE_MS)
    return () => clearInterval(timer)
  }, [done])
  // With the pill the hint speaks about the line. A place that is not known says nothing about
  // other people: the first hint stays.
  const lined = pill !== null && !pill.gone && pill.ahead !== null
  const hint = retrying ? HINTS.retrying : !lined ? HINTS.first : pill.ahead === 0 ? HINTS.turn : HINTS.line
  const oneLine = hint === HINTS.line || hint === HINTS.turn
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
      <View style={styles.below}>
        <View style={styles.belowOver}>
          {pill ? (
            <View style={styles.pill}>
              <QueuePill ahead={pill.ahead} waited={pill.waited} gone={pill.gone} />
            </View>
          ) : null}
          <Animated.View style={hintStyle}>
            {/* A new hint fades in at once, only the first one waits for the lines above it. */}
            <Fade key={hint} delay={hint === HINTS.first && !pill ? 1200 : 0}>
              <Text numberOfLines={oneLine ? 1 : undefined} adjustsFontSizeToFit={oneLine} style={[styles.hint, oneLine && styles.hintWide]}>
                {hint}
              </Text>
            </Fade>
          </Animated.View>
        </View>
      </View>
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

function RefusedNote({ reason, onBack }: { reason: RefusedReason; onBack: () => void }) {
  return (
    <>
      <Fade>
        <Text style={[styles.line, { marginTop: 40 }]}>{REFUSED[reason].title}</Text>
      </Fade>
      <Fade delay={300}>
        <Text style={styles.slowText}>{REFUSED[reason].text}</Text>
      </Fade>
      <Fade delay={500}>
        <Pressable accessibilityRole="button" onPress={onBack} style={({ pressed }) => [styles.notify, pressed && { opacity: 0.6 }]}>
          <Text style={styles.notifyText}>Back</Text>
        </Pressable>
      </Fade>
    </>
  )
}

function Slow({ pill }: { pill: Pill }) {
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
      {/* The pill was on screen before the slow state came: it does not slide in again. */}
      {pill ? (
        <View style={styles.pill}>
          <QueuePill ahead={pill.ahead} waited={pill.waited} gone={pill.gone} slideIn={false} />
        </View>
      ) : null}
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
  below: { alignSelf: 'stretch', height: HINT_ROOM },
  belowOver: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' },
  pill: { marginTop: 22 },
  hint: { marginTop: 22, maxWidth: 250, textAlign: 'center', fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.quiet },
  // The two hints about the line stay on one line.
  hintWide: { marginTop: 16, maxWidth: 340 },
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
