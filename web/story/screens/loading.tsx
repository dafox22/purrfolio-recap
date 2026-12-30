import { type ReactNode, useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import { MittensSniff } from '@/components/recap/mittens-sniff'
import { Fade } from '@/components/recap/motion'
import { QueuePill } from '@/components/recap/queue-pill'
import { Attribution, RecapScreen } from '@/components/recap/screen'
import { colors, fonts } from '@/constants/theme'
import { QUICK_FADE_MS, setScene } from '@/features/music/music'
import { type Refused, useRecapJob } from '@/features/recap/use-recap-job'
import { useRouter } from '../router'
import { useVisit } from '../visit'

// The loading screen of the app (mobile/app/loading.tsx) for the website: the same lines, the same
// times and the same pill. Other words where the app talks about the phone, about signing in or
// about a notification: a page can only be left open.

const LINES = [
  'Sniffing through your bags…',
  'Checking your picks…',
  'Licking the red candles clean…',
  'Knocking your bags off the table…',
  'Reading your trades…',
  'Almost there.',
]
const LINE_MS = 2000
const LINE_OUT_MS = 180
const LINE_IN_MS = 380
const READY_LINE = "Sniffed through everything. It's ready."
const READY_SHOWN_MS = 1500
const LEAVE_MS = 520
const leaveFrames = { from: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] }, to: { opacity: 0, transform: [{ translateY: -48 }, { scale: 1.08 }] } }
const MIN_SHOWN_MS = 5750
const PILL_AFTER_S = 5

const OPEN_TAB = "You can keep this tab open. We'll show it here when it's ready."
const HINTS = {
  first: 'Big wallets take a little longer.\nThanks for waiting.',
  retrying: 'Something went wrong on our side.\nTrying again…',
  offline: 'No connection right now.\nTrying again…',
  line: 'Lots of people are opening their Recap right now.',
  turn: 'Almost there. Thanks for waiting.',
}
const REFUSED: Record<Refused, { title: string; text: string }> = {
  busy: { title: 'Mittens needs a nap.', text: 'Too many Recaps were opened today. Please come back tomorrow.' },
  daily: { title: 'That is enough for today.', text: 'Many wallets were opened from here today. Please come back tomorrow.' },
  wallets: { title: 'That is enough for today.', text: 'Many wallets were opened from here today. Please come back tomorrow.' },
}

export function Loading() {
  const router = useRouter()
  const { wallet, example } = useVisit()
  // The job needs a word where the app has its session. It goes nowhere (shims/api.ts).
  const job = useRecapJob('web', [wallet], true, null, example)
  const still = useReducedMotion()

  const [loopDone, setLoopDone] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setLoopDone(true), MIN_SHOWN_MS)
    return () => clearTimeout(timer)
  }, [])
  const [waited, setWaited] = useState(0)
  useEffect(() => {
    const began = Date.now()
    const timer = setInterval(() => setWaited(Math.floor((Date.now() - began) / 1000)), 250)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!loopDone || (job.outcome !== 'not_enough_data' && job.outcome !== 'bot')) return
    router.replace({ pathname: '/nothing', params: { why: job.outcome, ...(job.readAt ? { readAt: String(job.readAt) } : {}) } })
  }, [job.outcome, job.readAt, loopDone, router])

  const ready = loopDone && job.outcome === 'ready'
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    if (!ready) return
    setScene('story', QUICK_FADE_MS)
    const lift = setTimeout(() => setLeaving(true), READY_SHOWN_MS)
    const go = setTimeout(() => router.replace('/recap'), READY_SHOWN_MS + (still ? 0 : LEAVE_MS))
    return () => {
      clearTimeout(lift)
      clearTimeout(go)
    }
  }, [ready, router, still])

  const waiting = job.outcome === null
  const [answeredAt, setAnsweredAt] = useState<number | null>(null)
  if (!waiting && answeredAt === null) setAnsweredAt(waited)
  const pill: Pill = waited >= PILL_AFTER_S && (answeredAt === null || answeredAt >= PILL_AFTER_S) ? { ahead: job.ahead, waited, gone: !waiting } : null

  return (
    <RecapScreen>
      <Animated.View style={[styles.middle, leaving && !still && { animationName: leaveFrames, animationDuration: `${LEAVE_MS}ms`, animationTimingFunction: 'ease-in', animationFillMode: 'both' }]}>
        <MittensSniff done={ready} />
        {job.refused ? (
          <Note title={REFUSED[job.refused].title} text={REFUSED[job.refused].text}>
            <Fade delay={500}>
              <Pressable accessibilityRole="button" onPress={() => router.replace('/')} style={({ pressed }) => [styles.back, pressed && { opacity: 0.6 }]}>
                <Text style={styles.backText}>Back</Text>
              </Pressable>
            </Fade>
          </Note>
        ) : job.waiting ? (
          <NextDay resetAt={job.waiting.resetAt} position={job.waiting.position} />
        ) : job.slow && !ready ? (
          <Note
            title={job.offline ? 'No connection.' : 'This is taking longer than we expected.'}
            text={job.offline ? 'Your computer has no connection right now. We keep trying, and your Recap starts as soon as it is back online.' : OPEN_TAB}
          >
            {pill ? (
              <View style={styles.pill}>
                <QueuePill ahead={pill.ahead} waited={pill.waited} gone={pill.gone} slideIn={false} />
              </View>
            ) : null}
          </Note>
        ) : (
          <Normal retrying={job.retrying} offline={job.offline} done={ready} pill={pill} />
        )}
      </Animated.View>
      <Attribution />
    </RecapScreen>
  )
}

type Pill = { ahead: number | null; waited: number; gone: boolean } | null

function Normal({ retrying, offline, done, pill }: { retrying: boolean; offline: boolean; done: boolean; pill: Pill }) {
  const still = useReducedMotion()
  const [index, setIndex] = useState(0)
  useEffect(() => {
    if (done) return
    const timer = setInterval(() => setIndex((current) => (current + 1) % LINES.length), LINE_MS)
    return () => clearInterval(timer)
  }, [done])
  // A place that is not known says nothing about other people: the first hint stays.
  const lined = pill !== null && !pill.gone && pill.ahead !== null
  const hint = retrying ? (offline ? HINTS.offline : HINTS.retrying) : !lined ? HINTS.first : pill.ahead === 0 ? HINTS.turn : HINTS.line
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
          <Animated.View style={[{ opacity: done ? 0 : 1 }, !still && { transitionProperty: 'opacity', transitionDuration: 300 }]}>
            <Fade key={hint} delay={hint === HINTS.first && !pill ? 1200 : 0}>
              <Text style={[styles.hint, (hint === HINTS.line || hint === HINTS.turn) && styles.hintWide]}>{hint}</Text>
            </Fade>
          </Animated.View>
        </View>
      </View>
    </>
  )
}

// A line goes first, then the next one comes: two lines are never read through each other.
function Line({ text, shown }: { text: string; shown: boolean }) {
  const still = useReducedMotion()
  return (
    <Animated.Text
      aria-hidden={!shown}
      style={[
        styles.line,
        styles.lineStacked,
        { opacity: shown ? 1 : 0, transform: [{ translateY: shown || still ? 0 : 10 }] },
        !still && { transitionProperty: ['opacity', 'transform'], transitionDuration: shown ? LINE_IN_MS : LINE_OUT_MS, transitionDelay: shown ? LINE_OUT_MS : 0, transitionTimingFunction: 'ease-out' },
      ]}
    >
      {text}
    </Animated.Text>
  )
}

function Note({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <>
      <Fade>
        <Text style={[styles.line, { marginTop: 40 }]}>{title}</Text>
      </Fade>
      <Fade delay={300}>
        <Text style={styles.noteText}>{text}</Text>
      </Fade>
      {children}
    </>
  )
}

// The day's recaps were used up: this one starts by itself at 00:00 UTC.
function NextDay({ resetAt, position }: { resetAt: number; position: number | null }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [])
  const left = Math.max(0, Math.ceil((resetAt - now) / 1000))
  return (
    <>
      <Fade>
        <Text style={[styles.line, { marginTop: 40 }]}>Daily limit reached.</Text>
      </Fade>
      <View style={styles.pill}>
        <QueuePill ahead={null} waited={0} startsIn={left} />
      </View>
      {left > 0 && position === null ? null : (
        <Fade delay={200}>
          <Text style={styles.place}>{left > 0 && position !== null ? `You're #${position.toLocaleString('en-US')} in line.` : 'Starting your Recap…'}</Text>
        </Fade>
      )}
      <Fade delay={300}>
        <Text style={styles.noteText}>So many Recaps were opened today that Mittens is out of sniffs until midnight UTC. Keep this tab open and yours starts by itself then, or paste the wallet again tomorrow.</Text>
      </Fade>
    </>
  )
}

const styles = StyleSheet.create({
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  lines: { alignSelf: 'stretch', height: 92, marginTop: 40 },
  line: { fontFamily: fonts.serif, fontSize: 34, lineHeight: 36, paddingBottom: 8, marginBottom: -8, color: colors.gold, textAlign: 'center' },
  lineStacked: { position: 'absolute', left: 0, right: 0, top: 0 },
  dots: { flexDirection: 'row', gap: 8, marginTop: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  below: { alignSelf: 'stretch', height: 60 },
  belowOver: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' },
  pill: { marginTop: 22 },
  hint: { marginTop: 22, maxWidth: 250, textAlign: 'center', fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.quiet },
  hintWide: { marginTop: 16, maxWidth: 340 },
  place: { marginTop: 18, textAlign: 'center', fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, color: colors.milk },
  noteText: { marginTop: 18, maxWidth: 290, textAlign: 'center', fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.muted },
  back: { marginTop: 24, height: 48, paddingHorizontal: 22, borderRadius: 24, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  backText: { fontFamily: fonts.bold, fontSize: 14, color: colors.milk },
})
