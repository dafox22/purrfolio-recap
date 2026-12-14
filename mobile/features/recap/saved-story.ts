import AsyncStorage from '@react-native-async-storage/async-storage'
import type { Story } from '@/utils/api'

// The last finished story, kept on the phone (UI check T3, approved by Foxy on 14 Dec). After the
// app was closed, "Open my Recap" shows it at once instead of 10 to 18 s of loading, and the story
// goes on from the part it was left on. The server is still asked: its answer replaces this one
// when it comes in time (a newer version of the story). Only for the same signed in wallet and the
// same wallet set. Nothing of it leaves the phone; signing out removes it.

const KEY = 'recap-saved-story-v1'

export interface SavedStory {
  owner: string
  // The wallets of the recap, in the order the app sends them, joined by commas.
  wallets: string
  jobId: string
  story: Story
  // The part of the story on show when the app was left. 0: the start.
  step: number
}

export const walletsKeyOf = (wallets: string[]) => wallets.join(',')

export async function loadSavedStory(owner: string | null, wallets: string[]): Promise<SavedStory | null> {
  if (!owner) return null
  try {
    const text = await AsyncStorage.getItem(KEY)
    if (!text) return null
    const saved = JSON.parse(text) as SavedStory
    return matches(saved, owner, wallets) ? saved : null
  } catch {
    return null
  }
}

export function matches(saved: Partial<SavedStory> | null, owner: string, wallets: string[]): saved is SavedStory {
  return Boolean(saved && saved.owner === owner && saved.wallets === walletsKeyOf(wallets) && typeof saved.jobId === 'string' && saved.story && typeof saved.step === 'number')
}

// A story from the server. The step is kept when it is the same recap job.
export async function saveStory(owner: string, wallets: string[], jobId: string, story: Story): Promise<void> {
  try {
    const before = JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null') as SavedStory | null
    const step = before && before.jobId === jobId ? before.step : 0
    await AsyncStorage.setItem(KEY, JSON.stringify({ owner, wallets: walletsKeyOf(wallets), jobId, story, step } satisfies SavedStory))
  } catch {
    // The phone keeps nothing: the next start loads as before.
  }
}

export async function saveStep(jobId: string | null, step: number): Promise<void> {
  if (!jobId) return
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null') as SavedStory | null
    if (!saved || saved.jobId !== jobId || saved.step === step) return
    await AsyncStorage.setItem(KEY, JSON.stringify({ ...saved, step }))
  } catch {
    // Not kept: the story starts at the beginning next time.
  }
}

export async function forgetSavedStory(): Promise<void> {
  await AsyncStorage.removeItem(KEY).catch(() => {})
}

// The part the story opens on, once: set when the loading screen used a saved story, taken by
// the story screen. Watch again and every later open start at the beginning.
let resumeStep = 0
export const setResumeStep = (step: number) => {
  resumeStep = Math.max(0, Math.floor(step))
}
export const peekResumeStep = () => resumeStep
export const takeResumeStep = () => {
  const step = resumeStep
  resumeStep = 0
  return step
}
