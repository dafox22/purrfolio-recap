import { useIsFocused, useNavigation, useRouter } from 'expo-router'
import * as ScreenCapture from 'expo-screen-capture'
import { ReactNode, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { BackHandler } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'
import { Age } from '@/components/recap/age'
import { Days } from '@/components/recap/days'
import { Dna, DnaQuestion } from '@/components/recap/dna'
import { Early } from '@/components/recap/early'
import { FirstTrade } from '@/components/recap/first-trade'
import { Hold } from '@/components/recap/hold'
import { MoodDays } from '@/components/recap/mood-days'
import { Pack } from '@/components/recap/pack'
import { QuickGuess } from '@/components/recap/quick-guess'
import { RecapScreen } from '@/components/recap/screen'
import { ShareSheet } from '@/components/recap/share-sheet'
import { Standing } from '@/components/recap/standing'
import { LEAVE_MS, StoryFrame } from '@/components/recap/story-frame'
import { TopTokens } from '@/components/recap/top-tokens'
import { YearCard } from '@/components/recap/year-card'
import { goalText, useGoal } from '@/features/recap/goal'
import { saveStep, takeResumeStep } from '@/features/recap/saved-story'
import { getStoryJob, useStory } from '@/features/recap/use-story'
import { ShareSpec, shareSpecOf } from '@/features/share/share-card'
import { useSealInfo } from '@/features/recap/seal'
import { useSession } from '@/features/session/session-provider'
import type { Story } from '@/utils/api'

// The story: a vertical feed after the intro (build notes, section 2). Swipe up or the round arrow
// is the next part, swipe down and the system back are one part back. Nothing moves on by itself,
// except the answer of the quick guess and the card after the pack.
// A screenshot of a part opens the share sheet with the share card of that part. The questions and
// the pack have no card: a screenshot there does nothing.
// After the last part comes the end: the goal for 2027 and the Purrfolio slide.

type PartKey =
  | 'first'
  | 'days'
  | 'mood'
  | 'guess'
  | 'top'
  | 'hold'
  | 'age'
  | 'dnaQuestion'
  | 'dna'
  | 'early'
  | 'standing'
  | 'pack'
  | 'card'

interface Part {
  key: PartKey
  // The story screen this part belongs to (the place in the progress column), and its place in it.
  step: number
  part: number
  parts: number
}

// A part that shows no data (a question) carries no data source line.
const NO_SOURCE: PartKey[] = ['guess', 'dnaQuestion', 'pack']
// How long the motion of each part takes, from its first line to the last thing that comes in
// (the count, the chart, the late line). The bar of the part in the progress column fills in this time.
// Change it here when the motion of a part gets longer or shorter.
const MOTION_MS: Record<PartKey, number> = {
  first: 2500,
  days: 2200,
  mood: 2500,
  guess: 1600,
  top: 1900,
  hold: 2400,
  age: 1900,
  dnaQuestion: 1300,
  dna: 1700,
  early: 2100,
  standing: 3200,
  pack: 2300,
  card: 1500,
}
// A small line under the data source, on the parts that need one.
// Age: a coin's first Coingecko price can be from before it came to Solana ($BORG: 2018, 14 Dec).
// Standing: the rule of "still trades" in tokens.ts (ALIVE_LIQUIDITY_USD, a trade in 24 hours).
// Days and mood (step 2): the trades and the active days leave out trades under 5 dollars
// (DUST_USD in backend/src/decisions.ts), so they are fewer than a wallet's own history shows.
const TRADES_NOTE = 'Trades of $5 or more'
const NOTES: Partial<Record<PartKey, string>> = {
  days: TRADES_NOTE,
  mood: TRADES_NOTE,
  age: 'From the first Coingecko price, on any chain',
  early: 'Based on the closest weekly snapshot',
  standing: 'Trading: $1k+ in pools and a trade in 24 h',
}

// The parts this wallet gets, in order. A screen without data is left out, and its step with it.
function partsOf(story: Story): Part[] {
  const screens: PartKey[][] = []
  if (story.first) screens.push(['first'])
  if (story.activity) screens.push(story.activity.moodDays ? ['days', 'mood'] : ['days'])
  if (story.top) screens.push(['guess', 'top'])
  if (story.hold) screens.push(['hold'])
  if (story.age) screens.push(['age'])
  if (story.dna) screens.push(['dnaQuestion', 'dna'])
  if (story.early) screens.push(['early'])
  if (story.standing) screens.push(['standing'])
  if (story.card) screens.push(['pack', 'card'])
  return screens.flatMap((screen, index) =>
    screen.map((key, position) => ({ key, step: index + 1, part: position + 1, parts: screen.length })),
  )
}

function PartView({
  name,
  story,
  rip,
  onNext,
}: {
  name: PartKey
  story: Story
  rip: boolean
  onNext: () => void
}): ReactNode {
  if (name === 'first' && story.first) return <FirstTrade first={story.first} />
  if (name === 'days' && story.activity) return <Days activity={story.activity} />
  if (name === 'mood' && story.activity?.moodDays) return <MoodDays counts={story.activity.moodDays} />
  if (name === 'guess' && story.top)
    return <QuickGuess symbols={story.top.tokens.slice(0, 3).map((token) => token.symbol)} onAnswered={onNext} />
  if (name === 'top' && story.top) return <TopTokens top={story.top} />
  if (name === 'hold' && story.hold) return <Hold hold={story.hold} />
  if (name === 'age' && story.age) return <Age age={story.age} />
  if (name === 'dnaQuestion') return <DnaQuestion />
  if (name === 'dna' && story.dna) return <Dna dna={story.dna} />
  if (name === 'early' && story.early) return <Early early={story.early} />
  if (name === 'pack') return <Pack rip={rip} onOpened={onNext} />
  if (name === 'card' && story.card) return <YearCard story={story} />
  if (name === 'standing' && story.standing) return <Standing standing={story.standing} />
  return null
}

export default function StoryRoute() {
  const router = useRouter()
  const session = useSession()
  const story = useStory()
  // Asked here already, so the end screen knows at once whether a goal is sealed.
  useSealInfo()
  // After a restart the story opens on the part it was left on (saved-story.ts), once.
  // A kept part past the end of a shorter story opens the last one.
  const [index, setIndex] = useState(() => Math.max(0, Math.min(takeResumeStep(), (story ? partsOf(story).length : 1) - 1)))
  // The move that is under way: the part on show leaves first, then the next one comes.
  const [leaving, setLeaving] = useState<1 | -1 | null>(null)
  // 1 when the last move went forward, -1 when it went back.
  const [direction, setDirection] = useState<1 | -1>(1)
  const navigation = useNavigation()
  const still = useReducedMotion()
  // The part on which a swipe or the arrow asked the pack to open.
  const [ripAt, setRipAt] = useState<number | null>(null)
  const [share, setShare] = useState<ShareSpec | null>(null)
  const focused = useIsFocused()
  const { goal } = useGoal()

  useEffect(() => {
    if (!session.ready) return
    if (!session.signedIn && !session.example) router.replace('/')
    // The story lives in memory only. Without it (the app was restarted here) go back to the intro.
    else if (!story) router.replace('/recap')
  }, [router, session.example, session.ready, session.signedIn, story])

  const parts = useMemo(() => (story ? partsOf(story) : []), [story])
  const count = parts.length
  // Swipes made while a part is leaving. They are not lost: each one is one more part.
  const queued = useRef(0)

  // `queue`: the move comes from the finger. A move the story makes by itself is never kept for later.
  const go = (way: 1 | -1, queue = false) => {
    if (leaving !== null) {
      if (!queue) return
      if (way === leaving) queued.current += 1
      else if (queued.current > 0) queued.current -= 1
      return
    }
    queued.current = 0
    setDirection(way)
    setLeaving(way)
  }

  // The part on show has left: now the next one is built, or the next screen is opened.
  useEffect(() => {
    if (leaving === null) return
    const timer = setTimeout(
      () => {
        let next = index + leaving
        // The pack is never passed unopened: the moves stop on it.
        let more = queued.current
        queued.current = 0
        while (more > 0 && next >= 0 && next < count && !(leaving === 1 && parts[next].key === 'pack')) {
          next += leaving
          more -= 1
        }
        if (next < 0) {
          // Before the first part comes the intro.
          if (router.canGoBack()) router.back()
          else router.replace('/recap')
        } else if (next >= count) {
          router.push('/end')
        } else {
          setIndex(next)
          setRipAt(null)
          setLeaving(null)
        }
      },
      still ? 0 : LEAVE_MS,
    )
    return () => clearTimeout(timer)
  }, [count, index, leaving, parts, router, still])

  // Back from the end: the last part shows again.
  useEffect(() => navigation.addListener('focus', () => setLeaving(null)), [navigation])

  // The system back is one part back, like a swipe down. Before the first part comes the intro.
  const onBackPress = useEffectEvent(() => {
    go(-1, true)
    return true
  })
  useEffect(() => {
    if (!focused) return
    const handler = BackHandler.addEventListener('hardwareBackPress', () => onBackPress())
    return () => handler.remove()
  }, [focused])

  // The part on show is kept, so a restart goes on from here.
  useEffect(() => {
    if (count > 0 && index < count) saveStep(getStoryJob(), index)
  }, [count, index])

  const current = parts[index]
  const shareKey = current?.key

  // The screenshot is the way to share. The user's own screenshot stays in the gallery untouched.
  useEffect(() => {
    if (!focused || !story || !shareKey) return
    const spec = shareSpecOf(shareKey, story)
    if (!spec) return
    const listener = ScreenCapture.addScreenshotListener(() => setShare(spec))
    return () => listener.remove()
  }, [focused, shareKey, story])
  if (!story || !current) return <RecapScreen bar={false} />

  const next = () => go(1)
  // On the pack a swipe up or the arrow rips it open first; the pack then moves on by itself.
  const ask = () => (current.key === 'pack' && ripAt !== index ? setRipAt(index) : go(1, true))

  return (
    <>
      <StoryFrame
        step={current.step}
        steps={parts[parts.length - 1].step}
        part={current.part}
        parts={current.parts}
        fillMs={MOTION_MS[current.key]}
        onNext={ask}
        onBack={() => go(-1, true)}
        current={{ key: current.key, node: <PartView name={current.key} story={story} rip={ripAt === index} onNext={next} /> }}
        leaving={leaving !== null}
        direction={direction}
        source={!NO_SOURCE.includes(current.key)}
        note={NOTES[current.key]}
      />
      {share ? <ShareSheet spec={share} story={story} goal={session.example ? null : goalText(goal)} onClose={() => setShare(null)} /> : null}
    </>
  )
}
