import { useRouter } from 'expo-router'
import { ReactNode, useEffect, useState } from 'react'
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
import { Standing } from '@/components/recap/standing'
import { LEAVE_MS, StoryFrame } from '@/components/recap/story-frame'
import { TopTokens } from '@/components/recap/top-tokens'
import { YearCard } from '@/components/recap/year-card'
import { useStory } from '@/features/recap/use-story'
import { useSession } from '@/features/session/session-provider'
import type { Story } from '@/utils/api'

// The story: a vertical feed after the intro (build notes, section 2). Swipe up or the round arrow
// is the next part, swipe down is one part back. Nothing moves on by itself, except the answer of
// the quick guess.
// Built so far: screens 1 to 9. Until the next ones join, the last part has no arrow.

type PartKey = 'first' | 'days' | 'mood' | 'guess' | 'top' | 'hold' | 'age' | 'dnaQuestion' | 'dna' | 'early' | 'standing' | 'pack' | 'card'

interface Part {
  key: PartKey
  // The story screen this part belongs to (the place on the progress line), and its place in it.
  step: number
  part: number
  parts: number
}

// A part that shows no data (a question) carries no data source line.
const NO_SOURCE: PartKey[] = ['guess', 'dnaQuestion', 'pack']
// A line over the data source, on the parts that need one.
const NOTES: Partial<Record<PartKey, string>> = { dna: 'Counted by trades, not by money' }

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
  return screens.flatMap((screen, index) => screen.map((key, position) => ({ key, step: index + 1, part: position + 1, parts: screen.length })))
}

function PartView({ name, story, rip, onNext }: { name: PartKey; story: Story; rip: boolean; onNext: () => void }): ReactNode {
  if (name === 'first' && story.first) return <FirstTrade first={story.first} />
  if (name === 'days' && story.activity) return <Days activity={story.activity} />
  if (name === 'mood' && story.activity?.moodDays) return <MoodDays counts={story.activity.moodDays} />
  if (name === 'guess' && story.top) return <QuickGuess symbols={story.top.tokens.slice(0, 3).map((token) => token.symbol)} onAnswered={onNext} />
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
  const [index, setIndex] = useState(0)
  const [move, setMove] = useState<{ from: number; direction: 1 | -1 } | null>(null)
  // The part on which a swipe or the arrow asked the pack to open.
  const [ripAt, setRipAt] = useState<number | null>(null)

  useEffect(() => {
    if (!session.ready) return
    if (!session.signedIn) router.replace('/')
    // The story lives in memory only. Without it (the app was restarted here) go back to the intro.
    else if (!story) router.replace('/recap')
  }, [router, session.ready, session.signedIn, story])

  // The part that was left stays drawn while it fades out.
  useEffect(() => {
    if (!move) return
    const timer = setTimeout(() => setMove(null), LEAVE_MS)
    return () => clearTimeout(timer)
  }, [move])

  const parts = story ? partsOf(story) : []
  const current = parts[index]
  if (!story || !current) return <RecapScreen bar={false} />

  const go = (direction: 1 | -1) => {
    const next = index + direction
    if (next < 0) {
      // Before the first part comes the intro.
      if (router.canGoBack()) router.back()
      else router.replace('/recap')
      return
    }
    if (next >= parts.length) return
    setMove({ from: index, direction })
    setIndex(next)
    setRipAt(null)
  }
  const next = () => go(1)
  // On the pack a swipe up or the arrow rips it open first; the pack then moves on by itself.
  const ask = () => (current.key === 'pack' && ripAt !== index ? setRipAt(index) : go(1))
  const leaving = move && move.from !== index ? parts[move.from] : null
  const view = (part: Part, at: number) => ({ key: part.key, node: <PartView name={part.key} story={story} rip={ripAt === at} onNext={next} /> })

  return (
    <StoryFrame
      step={current.step}
      part={current.part}
      parts={current.parts}
      onNext={index + 1 < parts.length ? ask : undefined}
      onBack={() => go(-1)}
      current={view(current, index)}
      leaving={leaving && move ? view(leaving, move.from) : null}
      direction={move?.direction ?? 1}
      source={!NO_SOURCE.includes(current.key)}
      note={NOTES[current.key]}
    />
  )
}
