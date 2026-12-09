import { useRouter } from 'expo-router'
import { ReactNode, useEffect, useRef, useState } from 'react'
import { Days } from '@/components/recap/days'
import { FirstTrade } from '@/components/recap/first-trade'
import { MoodDays } from '@/components/recap/mood-days'
import { RecapScreen } from '@/components/recap/screen'
import { LEAVE_MS, StoryFrame } from '@/components/recap/story-frame'
import { useStory } from '@/features/recap/use-story'
import { useSession } from '@/features/session/session-provider'
import type { Story } from '@/utils/api'

// The story: a vertical feed after the intro (build notes, section 2). Swipe up or the round arrow
// is the next part, swipe down is one part back, nothing moves on by itself.
// Built so far: screens 1 and 2. Until the next ones join, the last part has no arrow.

interface Part {
  key: string
  // The story screen this part belongs to (the place on the progress line), and its place in it.
  step: number
  part: number
  parts: number
  node: ReactNode
}

// The parts this wallet gets, in order. A screen without data is left out.
function partsOf(story: Story): Part[] {
  const screens: { key: string; node: ReactNode }[][] = []
  if (story.first) screens.push([{ key: 'first', node: <FirstTrade first={story.first} /> }])
  if (story.activity) {
    const screen = [{ key: 'days', node: <Days activity={story.activity} /> }]
    if (story.activity.moodDays) screen.push({ key: 'mood', node: <MoodDays counts={story.activity.moodDays} /> })
    screens.push(screen)
  }
  return screens.flatMap((screen, index) => screen.map((item, position) => ({ ...item, step: index + 1, part: position + 1, parts: screen.length })))
}

export default function StoryRoute() {
  const router = useRouter()
  const session = useSession()
  const story = useStory()
  const [index, setIndex] = useState(0)
  const [move, setMove] = useState<{ from: number; direction: 1 | -1 } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    if (!session.ready) return
    if (!session.signedIn) router.replace('/')
    // The story lives in memory only. Without it (the app was restarted here) go back to the intro.
    else if (!story) router.replace('/recap')
  }, [router, session.ready, session.signedIn, story])
  useEffect(() => () => clearTimeout(timer.current), [])

  const parts = story ? partsOf(story) : []
  const current = parts[index]
  if (!current) return <RecapScreen bar={false} />

  const go = (direction: 1 | -1) => {
    const next = index + direction
    if (next < 0) {
      // Before the first part comes the intro.
      if (router.canGoBack()) router.back()
      else router.replace('/recap')
      return
    }
    if (next >= parts.length) return
    clearTimeout(timer.current)
    setMove({ from: index, direction })
    setIndex(next)
    timer.current = setTimeout(() => setMove(null), LEAVE_MS)
  }
  const leaving = move && move.from !== index ? parts[move.from] : null

  return (
    <StoryFrame
      step={current.step}
      part={current.part}
      parts={current.parts}
      onNext={index + 1 < parts.length ? () => go(1) : undefined}
      onBack={() => go(-1)}
      current={current}
      leaving={leaving}
      direction={move?.direction ?? 1}
    />
  )
}
