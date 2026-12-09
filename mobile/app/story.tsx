import { useRouter } from 'expo-router'
import { useEffect } from 'react'
import { FirstTrade } from '@/components/recap/first-trade'
import { RecapScreen } from '@/components/recap/screen'
import { StoryFrame } from '@/components/recap/story-frame'
import { useStory } from '@/features/recap/use-story'
import { useSession } from '@/features/session/session-provider'

// The story: a vertical feed of screens after the intro. Built so far: screen 1, the first trade.
// The next screens join here one by one; until then screen 1 has no arrow to a next part.
export default function StoryRoute() {
  const router = useRouter()
  const session = useSession()
  const story = useStory()

  useEffect(() => {
    if (!session.ready) return
    if (!session.signedIn) router.replace('/')
    // The story lives in memory only. Without it (the app was restarted here) go back to the intro.
    else if (!story) router.replace('/recap')
  }, [router, session.ready, session.signedIn, story])

  if (!story?.first) return <RecapScreen bar={false} />
  return (
    <StoryFrame step={1} onBack={() => (router.canGoBack() ? router.back() : router.replace('/recap'))}>
      <FirstTrade first={story.first} />
    </StoryFrame>
  )
}
