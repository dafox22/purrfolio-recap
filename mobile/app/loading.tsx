import { useLocalSearchParams, useRouter } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, withDelay, withTiming } from 'react-native-reanimated'
import { MittensSniff } from '@/components/recap/mittens-sniff'
import { Fade } from '@/components/recap/motion'
import { QueuePill } from '@/components/recap/queue-pill'
import { Attribution, RecapScreen } from '@/components/recap/screen'
import { colors, fonts } from '@/constants/theme'
import { QUICK_FADE_MS, setScene } from '@/features/music/music'
import { notifyWhenReady, type NotifyResult } from '@/features/recap/push'
import { loadSavedStory, setResumeStep } from '@/features/recap/saved-story'
import { useRecapJob, type Refused as RefusedReason } from '@/features/recap/use-recap-job'
import { setStoryJob, STORY_KEY } from '@/features/recap/use-story'
import { useSession } from '@/features/session/session-provider'

// Loading after "Open my Recap" on the opener (board F02_Load) and its slow state (board
// V02_LoadSlow). When the recap is ready Mittens sits down and says so, then the screen fades and
// lifts away and the intro comes (Foxy, 10 Dec).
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
// The loading screen stays at least this long before the ready line, also when the recap is
// already there (Foxy, 10 Dec: 5.75 s; before it was one loop of the 16 frames, 4.8 s).
const MIN_SHOWN_MS = 5750
// With a story kept on the phone (saved-story.ts, UI check T3, 14 Dec) the screen is short: the
// sniff shows this long, and the server gets this long to answer before the kept story is used.
const SAVED_SHOWN_MS = 1200
const SAVED_WAIT_MS = 4000
const SAVED_READY_MS = 700
// "Notify me" (build 9, Foxy, 14 Dec): on the slow and the waiting screen, only when the server
// says it can send "Your Recap is ready" (job.pushJob). The permission is asked after a tap only.
// idle: the button. busy: asking. Then the answer of notifyWhenReady (features/recap/push.ts).
type NotifyState = 'idle' | 'busy' | NotifyResult
const NOTIFY_WORDS: Record<NotifyResult, string> = {
  on: 'Mittens will tell you when it is ready.',
  denied: 'Notifications are off for this app.',
  failed: 'That did not work. Your Recap will wait for you.',
}
// The pill with the place in line comes when the recap is not ready after this long.
const PILL_AFTER_S = 5
// The room of the hint under the dots. The pill and the hint are laid over it, so nothing
// above them moves when the pill comes.
const HINT_ROOM = 60
const HINTS = {
  first: 'Big wallets take a little longer.\nThanks for waiting.',
  retrying: 'Something went wrong on our side.\nTrying again…',
  // No answer at all: the phone is offline (UI check T1, 14 Dec).
  offline: 'No connection right now.\nTrying again…',
  // Solana has not said yet whether the wallet holds a Seeker Genesis Token (Foxy, 15 Dec).
  seeker: 'Checking your Seeker Genesis Token.\nOne moment…',
  line: 'Lots of people are opening their Recap right now.',
  turn: 'Almost there. Thanks for waiting.',
}

// A recap that waits for the next day (Foxy, 13 Dec): the day's recaps were used up when it was
// asked for, so it starts by itself at 00:00 UTC, in the order of asking. Wording by Claude, 13 Dec,
// in the voice of the slow state; approved by Foxy on 14 Dec.
const WAITING = {
  title: 'Daily limit reached.',
  text: 'So many Recaps were opened today that Mittens is out of sniffs until midnight UTC. Yours is saved in line and starts by itself then. You can close the app and come back later.',
  now: 'Starting your Recap…',
}

// When the server would not start the recap (its stops for Coingecko credits). Wording by
// Claude, 10 Dec, approved by Foxy on 14 Dec.
const REFUSED: Record<RefusedReason, { title: string; text: string }> = {
  busy: { title: 'Mittens needs a nap.', text: 'Too many Recaps were opened today. Please come back tomorrow.' },
  daily: { title: 'That is enough for today.', text: 'This wallet made its Recaps for today. Please come back tomorrow.' },
  wallets: { title: 'That is too many wallets.', text: 'Unlock up to 10 wallets with a Seeker Genesis Token. Without one your Recap is for the wallet you signed in with. Remove the others and try again.' },
}

export default function Loading() {
  const router = useRouter()
  const session = useSession()
  // In development the states can be looked at alone: /loading?preview=normal, slow or ready.
  // With ?ahead=7 a preview also shows that place in line; without it the place is not known.
  // /loading?preview=waiting&position=12&startsIn=3725 shows a recap that waits for the next day.
  const { preview, ahead: previewAhead, position: previewPosition, startsIn: previewStartsIn } = useLocalSearchParams<{ preview?: string; ahead?: string; position?: string; startsIn?: string }>()
  const previewing = __DEV__ && Boolean(preview)
  // Signed in, or looking at the example Recap without a sign in (build 13).
  const open = session.signedIn || session.example
  const job = useRecapJob(session.token, session.wallets, session.ready && open && !previewing && session.wallets.length > 0, session.address, session.example)
  const [notifyState, setNotifyState] = useState<NotifyState>('idle')
  const pushJob = job.pushJob
  const sessionToken = session.token
  const notify =
    pushJob && sessionToken
      ? {
          state: notifyState,
          ask: () => {
            if (notifyState !== 'idle') return
            setNotifyState('busy')
            notifyWhenReady(sessionToken, pushJob).then(setNotifyState)
          },
        }
      : notifyState === 'idle' || notifyState === 'busy'
        ? null
        : { state: notifyState, ask: () => {} }
  const queryClient = useQueryClient()

  // A story kept from an earlier open of the same wallets. It is shown while the server is asked;
  // an answer from the server in time replaces it.
  const [saved, setSaved] = useState<boolean | null>(previewing ? false : null)
  useEffect(() => {
    if (previewing || !session.ready) return
    let alive = true
    loadSavedStory(session.address, session.wallets).then((found) => {
      if (!alive) return
      if (found) {
        queryClient.setQueryData(STORY_KEY, found.story)
        setStoryJob(found.jobId)
        setResumeStep(found.step)
      }
      setSaved(Boolean(found))
    })
    return () => {
      alive = false
    }
    // Asked once, when the screen opens with the session read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewing, session.ready])
  const slow = previewing ? preview === 'slow' : job.slow
  const still = useReducedMotion()

  // Mittens sniffs for at least MIN_SHOWN_MS, also when the data is ready earlier.
  const [loopDone, setLoopDone] = useState(false)
  useEffect(() => {
    if (saved === null) return
    const timer = setTimeout(() => setLoopDone(true), saved ? SAVED_SHOWN_MS : MIN_SHOWN_MS)
    return () => clearTimeout(timer)
  }, [saved])
  // The kept story is used when the server has not answered after SAVED_WAIT_MS, or cannot be reached.
  const [savedDue, setSavedDue] = useState(false)
  useEffect(() => {
    if (!saved) return
    const timer = setTimeout(() => setSavedDue(true), SAVED_WAIT_MS)
    return () => clearTimeout(timer)
  }, [saved])
  const fromSaved = Boolean(saved) && job.outcome === null && !job.refused && !job.waiting && (savedDue || job.offline || job.retrying)

  // The whole seconds since this screen came, which is right after the tap that asked for the recap.
  const [waited, setWaited] = useState(0)
  useEffect(() => {
    const began = Date.now()
    const timer = setInterval(() => setWaited(Math.floor((Date.now() - began) / 1000)), 250)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (previewing || !session.ready) return
    if (!open || job.signedOut) {
      if (job.signedOut) session.signOut({ expired: true })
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
    // The gate says up to which day the trades were counted.
    if (job.outcome === 'not_enough_data') router.replace({ pathname: '/no-data', params: job.readAt ? { readAt: String(job.readAt) } : {} })
    else if (job.outcome === 'bot') router.replace({ pathname: '/bot', params: job.botWallet ? { wallet: job.botWallet } : {} })
  }, [job.botWallet, job.outcome, job.readAt, job.signedOut, loopDone, open, previewing, router, session])

  // The recap is ready: the ready line stays for a moment, then the screen lifts away.
  const ready = loopDone && (previewing ? preview === 'ready' : session.ready && open && !job.signedOut && (job.outcome === 'ready' || fromSaved))
  const [leaving, setLeaving] = useState(false)
  // The song of the recap starts with the ready line (Foxy, 10 Dec), not only on the intro.
  useEffect(() => {
    if (ready) setScene('story', QUICK_FADE_MS)
  }, [ready])
  useEffect(() => {
    if (!ready) return
    const shown = saved ? SAVED_READY_MS : READY_SHOWN_MS
    const lift = setTimeout(() => setLeaving(true), shown)
    const go = previewing ? null : setTimeout(() => router.replace('/recap'), shown + (still ? 0 : LEAVE_MS))
    return () => {
      clearTimeout(lift)
      if (go) clearTimeout(go)
    }
  }, [previewing, ready, router, saved, still])

  // The pill: there from 5 s on while the server has no answer about the recap. When the answer
  // comes it fades away.
  // The server's stop, or its preview: /loading?preview=busy, daily or wallets.
  const refused: RefusedReason | null = previewing ? (preview === 'busy' || preview === 'daily' || preview === 'wallets' ? preview : null) : job.refused
  // A recap that waits for the next day, or its preview.
  const [previewOpened] = useState(() => Date.now())
  const nextDay: { resetAt: number; position: number | null } | null = previewing
    ? preview === 'waiting'
      ? {
          resetAt: previewOpened + 1000 * (previewStartsIn && /^\d+$/.test(previewStartsIn) ? Number(previewStartsIn) : 5 * 3600 + 42 * 60 + 10),
          position: previewPosition && /^\d+$/.test(previewPosition) ? Number(previewPosition) : null,
        }
      : null
    : job.waiting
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
        ) : nextDay ? (
          <NextDay resetAt={nextDay.resetAt} position={nextDay.position} notify={notify} />
        ) : slow && !ready ? (
          <Slow pill={pill} offline={!previewing && job.offline} checking={!previewing && job.checkingSeeker} notify={job.offline ? null : notify} />
        ) : (
          <Normal retrying={job.retrying} offline={!previewing && job.offline} checking={!previewing && job.checkingSeeker} done={ready} pill={pill} />
        )}
      </Animated.View>
      <Attribution />
    </RecapScreen>
  )
}

type Pill = { ahead: number | null; waited: number; gone: boolean } | null

function Normal({ retrying, offline, checking, done, pill }: { retrying: boolean; offline: boolean; checking: boolean; done: boolean; pill: Pill }) {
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
  const hint = checking ? HINTS.seeker : retrying ? (offline ? HINTS.offline : HINTS.retrying) : !lined ? HINTS.first : pill.ahead === 0 ? HINTS.turn : HINTS.line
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

// The recap waits for 00:00 UTC: the count down to it, and its place among the waiting ones.
function NextDay({ resetAt, position, notify }: { resetAt: number; position: number | null; notify: Notify }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [])
  const left = Math.max(0, Math.ceil((resetAt - now) / 1000))
  return (
    <>
      <Fade>
        <Text style={[styles.line, { marginTop: 40 }]}>{WAITING.title}</Text>
      </Fade>
      <View style={styles.pill}>
        {/* The place is said in words below, so the pill counts down only. */}
        <QueuePill ahead={null} waited={0} startsIn={left} />
      </View>
      {left > 0 && position === null ? null : (
        <Fade delay={200}>
          <Text style={styles.place}>{left > 0 && position !== null ? `You're #${position.toLocaleString('en-US')} in line.` : WAITING.now}</Text>
        </Fade>
      )}
      <Fade delay={300}>
        <Text style={styles.slowText}>{WAITING.text}</Text>
      </Fade>
      <NotifyMe notify={notify} />
    </>
  )
}

type Notify = { state: NotifyState; ask: () => void } | null

// The quiet button, then one line with the answer.
function NotifyMe({ notify }: { notify: Notify }) {
  if (!notify) return null
  if (notify.state === 'idle' || notify.state === 'busy') {
    return (
      <Fade delay={500}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy: notify.state === 'busy' }}
          disabled={notify.state === 'busy'}
          onPress={notify.ask}
          style={({ pressed }) => [styles.notify, (pressed || notify.state === 'busy') && { opacity: 0.6 }]}
        >
          <Text style={styles.notifyText}>Notify me</Text>
        </Pressable>
      </Fade>
    )
  }
  return (
    <Fade>
      <Text style={styles.notifyDone}>{NOTIFY_WORDS[notify.state]}</Text>
    </Fade>
  )
}

function Slow({ pill, offline, checking, notify }: { pill: Pill; offline: boolean; checking: boolean; notify: Notify }) {
  return (
    <>
      <Fade>
        <Text style={[styles.line, { marginTop: 40 }]}>{offline ? 'No connection.' : checking ? 'Still checking your Seeker Genesis Token.' : 'This is taking longer than we expected.'}</Text>
      </Fade>
      <Fade delay={300}>
        <Text style={styles.slowText}>
          {/* Offline there is no queue to talk about (UI check T1, 14 Dec). */}
          {offline
            ? 'Your phone has no connection right now. We keep trying, and your Recap starts as soon as it is back online.'
            : checking
              ? 'Solana has not answered yet. We keep asking, and your Recap starts as soon as it does.'
              : 'Lots of people are opening their Recap right now. You are in the queue, so you can close the app and come back later. Your Recap will wait for you.'}
        </Text>
      </Fade>
      {/* The pill was on screen before the slow state came: it does not slide in again. */}
      {pill ? (
        <View style={styles.pill}>
          <QueuePill ahead={pill.ahead} waited={pill.waited} gone={pill.gone} slideIn={false} />
        </View>
      ) : null}
      <NotifyMe notify={notify} />
    </>
  )
}

const styles = StyleSheet.create({
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  lines: { alignSelf: 'stretch', height: 92, marginTop: 40 },
  // The padding gives the tails of g and y room: Android cuts them at the edge of a tight line box
  // (Foxy saw it on "That is enough for today.", 14 Dec). The margin takes the room back.
  line: { fontFamily: fonts.serif, fontSize: 34, lineHeight: 36, paddingBottom: 8, marginBottom: -8, color: colors.gold, textAlign: 'center' },
  lineStacked: { position: 'absolute', left: 0, right: 0, top: 0 },
  dots: { flexDirection: 'row', gap: 8, marginTop: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  below: { alignSelf: 'stretch', height: HINT_ROOM },
  belowOver: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' },
  pill: { marginTop: 22 },
  hint: { marginTop: 22, maxWidth: 250, textAlign: 'center', fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.quiet },
  // The two hints about the line stay on one line.
  hintWide: { marginTop: 16, maxWidth: 340 },
  place: { marginTop: 18, textAlign: 'center', fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, color: colors.milk },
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
  notifyDone: { marginTop: 24, maxWidth: 290, textAlign: 'center', fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.milk },
})
