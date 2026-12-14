import AsyncStorage from '@react-native-async-storage/async-storage'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { finalOwn } from '@/features/recap/own-goal'

// The goal for 2027 (build notes, section 8): five fixed choices and "Other" for a goal in the
// user's own words, one can be picked. Nothing is picked for the user: it is their own choice,
// and the app gives no advice and no numbers to hit. The goal is kept on the device, so the
// share card can carry it and next year's recap can say if it was kept. It leaves the device
// only when the user seals it onchain (features/recap/seal.ts).

export const GOALS = [
  { id: 'skr', text: 'Stake $SKR' },
  { id: 'memes', text: 'Fewer memecoins' },
  { id: 'defi', text: 'Try DeFi' },
  { id: 'night', text: 'Fewer night trades' },
  { id: 'stake', text: 'Stake $SOL' },
  { id: 'other', text: 'Other' },
] as const

export type GoalId = (typeof GOALS)[number]['id']

// The choices for this story. A goal the wallets already live by is not offered: a year mostly
// in DeFi does not get "Try DeFi" (UI check O6, Foxy said yes for build 8, 14 Dec). A goal picked
// before stays, so it is never lost. `topGroup`: the biggest group of the DNA, when there is one.
export function goalsFor(topGroup: string | null | undefined, picked: GoalId | null | undefined) {
  return GOALS.filter((goal) => !(goal.id === 'defi' && topGroup === 'defi' && picked !== 'defi'))
}

// `own`: the words typed under "Other". Kept when another choice is picked, so they come back.
export interface Goal {
  id: GoalId
  own: string
}

const OWN_EMPTY = 'My own goal'

const STORAGE_KEY = 'purrfolio-recap.goal-2027'
const OWN_KEY = 'purrfolio-recap.goal-2027.own'
const QUERY_KEY = ['recap-goal']

// The goal in words, as the promise slide and the share card show it. The own words pass the
// filter once more here, whatever way they came.
export function goalText(goal: Goal | null | undefined): string | null {
  if (!goal) return null
  if (goal.id === 'other') return finalOwn(goal.own) || OWN_EMPTY
  return GOALS.find((item) => item.id === goal.id)?.text ?? null
}

// The goal for a text that was sealed onchain: one of the fixed choices, or the user's own words.
export function goalFromText(text: string, own = ''): Goal {
  const fixed = GOALS.find((goal) => goal.id !== 'other' && goal.text === text)
  return fixed ? { id: fixed.id, own } : { id: 'other', own: text }
}

async function readGoal(): Promise<Goal | null> {
  const [stored, own] = await Promise.all([AsyncStorage.getItem(STORAGE_KEY).catch(() => null), AsyncStorage.getItem(OWN_KEY).catch(() => null)])
  // A choice that is gone from the list ("Hold at least 6 months") counts as no goal.
  if (!GOALS.some((goal) => goal.id === stored)) return null
  return { id: stored as GoalId, own: finalOwn(own ?? '') }
}

// The goal that was set, or null. `undefined` while it is being read.
export function useGoal() {
  const client = useQueryClient()
  const { data } = useQuery({ queryKey: QUERY_KEY, queryFn: readGoal, staleTime: Infinity })
  const setGoal = (goal: Goal) => {
    const kept = { id: goal.id, own: finalOwn(goal.own) }
    client.setQueryData(QUERY_KEY, kept)
    AsyncStorage.multiSet([
      [STORAGE_KEY, kept.id],
      [OWN_KEY, kept.own],
    ]).catch(() => {})
  }
  return { goal: data, setGoal }
}
