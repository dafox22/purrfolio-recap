import { useSyncExternalStore } from 'react'

// What the frame around the story (shell.tsx) knows about the screen inside it. The screens tell
// it here: which part shows, how far the story is, and what next and save do.

export interface StageState {
  // The story part on show, by its key in mobile/app/story.tsx. Null outside the story.
  part: string | null
  step: number
  steps: number
  // The share of the step's bar that is full, before and after the motion of this part.
  from: number
  to: number
  fillMs: number
  // The part on show has a share card.
  savable: boolean
  // Making a picture, or the last one that was made.
  saving: 'save' | 'share' | null
  saved: { url: string; how: 'saved' | 'shared' | 'failed' | 'again'; at: number } | null
}

const EMPTY: StageState = { part: null, step: 0, steps: 0, from: 0, to: 0, fillMs: 0, savable: false, saving: null, saved: null }
let state = EMPTY
const listeners = new Set<() => void>()

export function setStage(change: Partial<StageState>) {
  const next = { ...state, ...change }
  if ((Object.keys(change) as (keyof StageState)[]).every((key) => Object.is(state[key], next[key]))) return
  state = next
  for (const listener of listeners) listener()
}
export const getStage = () => state

export function useStage(): StageState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => state,
  )
}

// What the arrow of the part on show does.
let next: (() => void) | null = null
export const setNext = (action: (() => void) | null) => {
  next = action
}
export const runNext = () => next?.()

// The app opens its share sheet on a screenshot. Here the Save and Share buttons stand in for it.
let shot: (() => void) | null = null
export const setShot = (action: (() => void) | null) => {
  shot = action
  setStage({ savable: action !== null })
}
export function takeShot(how: 'save' | 'share') {
  if (!shot || state.saving) return
  setStage({ saving: how, saved: null })
  shot()
}

export function clearStage() {
  if (state.saved) URL.revokeObjectURL(state.saved.url)
  next = null
  shot = null
  state = EMPTY
  for (const listener of listeners) listener()
}

// The phone screen on the page: the app draws it 390 x 844, the shell scales it to the window.
export const WIDTH = 390
export const HEIGHT = 844
export const SCREEN_ID = 'recap-screen'
export function screenBox() {
  const box = document.getElementById(SCREEN_ID)?.getBoundingClientRect()
  return box && box.width > 0 ? { left: box.left, top: box.top, scale: box.width / WIDTH } : { left: 0, top: 0, scale: 1 }
}
