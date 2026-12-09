import AsyncStorage from '@react-native-async-storage/async-storage'
import { useQuery, useQueryClient } from '@tanstack/react-query'

// The goal for 2027 (build notes, section 8): six fixed choices, one can be picked. It is the
// user's own choice: the app gives no advice and no numbers to hit. The goal is kept on the
// device, so the share card can carry it and next year's recap can say if it was kept.

export const GOALS = [
  { id: 'hold', text: 'Hold at least 6 months' },
  { id: 'memes', text: 'Fewer memecoins' },
  { id: 'defi', text: 'Try DeFi' },
  { id: 'night', text: 'Fewer night trades' },
  { id: 'stake', text: 'Stake $SOL' },
  { id: 'beat', text: 'Beat just holding $SOL' },
] as const

export type GoalId = (typeof GOALS)[number]['id']

const STORAGE_KEY = 'purrfolio-recap.goal-2027'
const QUERY_KEY = ['recap-goal']

export const goalText = (id: GoalId | null | undefined) => GOALS.find((goal) => goal.id === id)?.text ?? null

async function readGoal(): Promise<GoalId | null> {
  const stored = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null)
  return GOALS.some((goal) => goal.id === stored) ? (stored as GoalId) : null
}

// The goal that was set, or null. `undefined` while it is being read.
export function useGoal() {
  const client = useQueryClient()
  const { data } = useQuery({ queryKey: QUERY_KEY, queryFn: readGoal, staleTime: Infinity })
  const setGoal = (id: GoalId) => {
    client.setQueryData(QUERY_KEY, id)
    AsyncStorage.setItem(STORAGE_KEY, id).catch(() => {})
  }
  return { goal: data, setGoal }
}
