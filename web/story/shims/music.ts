import { useSyncExternalStore } from 'react'
import { TRACKS, type TrackId } from '@/features/music/tracks'

// Stands in for mobile/features/music/music.ts with the browser's own player. The same songs on
// the same screens. The sound is off until the visitor turns it on, and no song is downloaded
// before that.

export const QUICK_FADE_MS = 300
const FADE_MS = 1000
const STEP_MS = 50

let state: { scene: TrackId | null; on: boolean } = { scene: null, on: false }
const listeners = new Set<() => void>()
const set = (change: Partial<typeof state>) => {
  state = { ...state, ...change }
  for (const listener of listeners) listener()
}

let player: HTMLAudioElement | null = null
let playing: TrackId | null = null
let fading: ReturnType<typeof setInterval> | undefined

const fileOf = (track: TrackId) => {
  const file = TRACKS[track].file as unknown as string | { uri: string } | null
  return typeof file === 'string' ? file : (file?.uri ?? '')
}

function settle() {
  clearInterval(fading)
  const wanted = state.on && !document.hidden ? state.scene : null
  if (!wanted) return player?.pause()
  player ??= Object.assign(new Audio(), { loop: true })
  if (playing !== wanted) {
    player.src = fileOf(wanted)
    playing = wanted
  }
  player.volume = 1
  // A browser may still say no: then it is off, and the button says so.
  player.play().catch((error: DOMException) => {
    if (error.name === 'NotAllowedError') set({ on: false })
  })
}

export function setScene(scene: TrackId | null, fade = FADE_MS) {
  if (scene === state.scene) return
  set({ scene })
  clearInterval(fading)
  if (!player || player.paused) return settle()
  const old = player
  fading = setInterval(() => {
    const next = old.volume - STEP_MS / fade
    if (next <= 0) settle()
    else old.volume = next
  }, STEP_MS)
}

export function toggleMute() {
  set({ on: !state.on })
  settle()
}

export function stopMusic() {
  clearInterval(fading)
  set({ scene: null })
  player?.pause()
}

document.addEventListener('visibilitychange', settle)

export const useMusic = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => state,
  )
