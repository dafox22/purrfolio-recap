import { useQuery } from '@tanstack/react-query'
import type { Story } from '@/utils/api'

// The story of the recap that was loaded last. The loading screen puts it here when the job is
// ready (features/recap/use-recap-job.ts); nothing fetches it on its own.
export const STORY_KEY = ['recap-story']
// The $SOL line of the intro, the same for everyone.
export const SOL_KEY = ['sol-year']

// The id of the recap job the story came from. The server wants it when a goal is sealed.
let storyJob: string | null = null
export const setStoryJob = (id: string | null) => {
  storyJob = id
}
export const getStoryJob = () => storyJob

export function useStory(): Story | null {
  const query = useQuery<Story | null>({ queryKey: STORY_KEY, queryFn: () => null, enabled: false, staleTime: Infinity, gcTime: Infinity })
  return query.data ?? null
}
