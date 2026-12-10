import AsyncStorage from '@react-native-async-storage/async-storage'
import { useQuery, useQueryClient } from '@tanstack/react-query'

// The goal for 2027 (build notes, section 8): five fixed choices and "Other" for a goal in the
// user's own words, one can be picked. It is the user's own choice: the app gives no advice and no
// numbers to hit. The goal is kept on the device, so the share card can carry it and next year's
// recap can say if it was kept.

export const GOALS = [
  { id: 'skr', text: 'Stake $SKR' },
  { id: 'memes', text: 'Fewer memecoins' },
  { id: 'defi', text: 'Try DeFi' },
  { id: 'night', text: 'Fewer night trades' },
  { id: 'stake', text: 'Stake $SOL' },
  { id: 'other', text: 'Other' },
] as const

export type GoalId = (typeof GOALS)[number]['id']

// `own`: the words typed under "Other". Kept when another choice is picked, so they come back.
export interface Goal {
  id: GoalId
  own: string
}

// The choice that is picked when the screen opens for the first time.
export const FIRST_GOAL: GoalId = 'skr'
export const OWN_MAX_WORDS = 6
export const OWN_MAX_CHARS = 48
const OWN_EMPTY = 'My own goal'

const STORAGE_KEY = 'purrfolio-recap.goal-2027'
const OWN_KEY = 'purrfolio-recap.goal-2027.own'
const QUERY_KEY = ['recap-goal']

export const ownWords = (text: string) => text.split(' ').filter(Boolean).length

// The own goal while it is typed: one line, single spaces, at most 6 words and 48 characters.
// Anything more is cut off.
export function trimOwn(text: string): string {
  const clean = text.replace(/\s+/g, ' ').replace(/^ /, '').slice(0, OWN_MAX_CHARS)
  const words = clean.split(' ').filter(Boolean)
  // A seventh word is cut off. The space after the sixth stays, so more typing does not grow
  // the sixth word.
  if (words.length > OWN_MAX_WORDS) return `${words.slice(0, OWN_MAX_WORDS).join(' ')} `.slice(0, OWN_MAX_CHARS)
  return clean
}

// The goal in words, as the promise slide and the share card show it.
export function goalText(goal: Goal | null | undefined): string | null {
  if (!goal) return null
  if (goal.id === 'other') return goal.own.trim() || OWN_EMPTY
  return GOALS.find((item) => item.id === goal.id)?.text ?? null
}

async function readGoal(): Promise<Goal | null> {
  const [stored, own] = await Promise.all([AsyncStorage.getItem(STORAGE_KEY).catch(() => null), AsyncStorage.getItem(OWN_KEY).catch(() => null)])
  // A choice that is gone from the list ("Hold at least 6 months") counts as no goal.
  if (!GOALS.some((goal) => goal.id === stored)) return null
  return { id: stored as GoalId, own: trimOwn(own ?? '') }
}

// The goal that was set, or null. `undefined` while it is being read.
export function useGoal() {
  const client = useQueryClient()
  const { data } = useQuery({ queryKey: QUERY_KEY, queryFn: readGoal, staleTime: Infinity })
  const setGoal = (goal: Goal) => {
    const kept = { id: goal.id, own: trimOwn(goal.own).trim() }
    client.setQueryData(QUERY_KEY, kept)
    AsyncStorage.multiSet([
      [STORAGE_KEY, kept.id],
      [OWN_KEY, kept.own],
    ]).catch(() => {})
  }
  return { goal: data, setGoal }
}
