import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio'
import { useSyncExternalStore } from 'react'
import { AppState } from 'react-native'
import { TRACKS, type TrackId } from '@/features/music/tracks'

// One player for the whole recap. The screens only say which track they want (setScene); this
// file fades the old track out, starts the new one, and keeps the mute choice for the session.

export interface MusicState {
  // The track the screen on show asks for.
  scene: TrackId | null
  // The track that is loaded. It differs from `scene` while the old track fades out.
  track: TrackId | null
  muted: boolean
  // True for a few seconds after a track starts or the mute changes: the record shows its pill.
  out: boolean
  // True when something else stopped the player (another app took the sound). The record then
  // shows as muted, and a tap on the open pill plays again.
  silenced: boolean
}

// The old track fades out this long before the next one starts.
const FADE_MS = 1000
// The loading track goes faster: the song starts with the line that says the recap is ready.
export const QUICK_FADE_MS = 300
const FADE_STEP_MS = 50
// The pill slides out (0.6 s) and stays about 3 s.
const OUT_MS = 3600
// A player that should play and has not for this long was stopped from outside.
const SILENT_AFTER_MS = 800

let state: MusicState = { scene: null, track: null, muted: false, out: false, silenced: false }
const listeners = new Set<() => void>()
let player: AudioPlayer | null = null
let fading: ReturnType<typeof setInterval> | null = null
let tucking: ReturnType<typeof setTimeout> | null = null
let coming: ReturnType<typeof setTimeout> | null = null
let foreground = AppState.currentState === 'active'
// The volume as it is now, so a new fade goes on from there and does not jump back up.
let level = 1
// True once the player was heard playing after the last time it was started.
let heard = false
let hush: ReturnType<typeof setTimeout> | null = null

function set(change: Partial<MusicState>) {
  state = { ...state, ...change }
  for (const listener of listeners) listener()
}

// Sound must never break the recap: a player that fails is only silent.
function quietly(action: () => void) {
  try {
    action()
  } catch {
    // Nothing to do: the screen works without sound.
  }
}

function loud(value: number) {
  level = value
  quietly(() => {
    if (player) player.volume = value
  })
}

// Starts the player. Until it is heard, a "not playing" from it means only that it has not begun.
function start() {
  heard = false
  if (hush) clearTimeout(hush)
  hush = null
  quietly(() => player?.play())
}

const shouldPlay = () => state.track !== null && !state.muted && foreground

// The player tells what it does. When it stops without being told to (another app took the
// sound), the record must not go on saying "NOW PLAYING" over silence.
function watch(made: AudioPlayer) {
  made.addListener('playbackStatusUpdate', (status) => {
    if (made !== player) return
    if (status.playing) {
      heard = true
      if (hush) clearTimeout(hush)
      hush = null
      // It plays again by itself (a call ended): the record follows.
      if (state.silenced && shouldPlay()) set({ silenced: false })
      return
    }
    if (!shouldPlay() || !heard || state.silenced || hush) return
    hush = setTimeout(() => {
      hush = null
      let playing = false
      quietly(() => {
        playing = Boolean(player?.playing)
      })
      if (shouldPlay() && !playing) set({ silenced: true })
    }, SILENT_AFTER_MS)
  })
}

// The track that should be loaded: the scene's, when it has a file.
const wanted = () => (state.scene && TRACKS[state.scene].file !== null ? state.scene : null)

function stopFade() {
  if (fading) clearInterval(fading)
  fading = null
}

function stopPill() {
  if (tucking) clearTimeout(tucking)
  if (coming) clearTimeout(coming)
  tucking = null
  coming = null
}

// The pill goes in now, also one that was about to come out.
export function tuckPill() {
  stopPill()
  set({ out: false })
}

// The pill comes out, at once or after a wait, and tucks itself in again.
function announce(wait = 0) {
  stopPill()
  if (wait > 0) {
    // Until then it is tucked in: the name it would show is about to change.
    set({ out: false })
    coming = setTimeout(() => {
      coming = null
      announce()
    }, wait)
    return
  }
  set({ out: true })
  tucking = setTimeout(() => {
    tucking = null
    set({ out: false })
  }, OUT_MS)
}

// Loads the wanted track, or stops when no track is wanted.
function settle() {
  stopFade()
  const next = wanted()
  if (next === state.track) {
    loud(1)
    return
  }
  if (!next) {
    quietly(() => player?.pause())
    stopPill()
    set({ track: null, out: false })
    return
  }
  const file = TRACKS[next].file
  quietly(() => {
    if (!player) {
      // The music takes the sound from other apps while it plays and gives it back when it stops.
      setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'doNotMix', shouldPlayInBackground: false }).catch(() => {})
      player = createAudioPlayer(file)
      watch(player)
    } else player.replace(file)
    player.loop = true
  })
  loud(1)
  set({ track: next, silenced: false })
  if (shouldPlay()) start()
  announce(TRACKS[next].pillAfterMs)
}

function fadeOut(time: number) {
  stopFade()
  // From the volume it has now: a fade that takes over from another one does not jump back up.
  fading = setInterval(() => {
    const next = level - FADE_STEP_MS / time
    if (next <= 0) return settle()
    loud(next)
  }, FADE_STEP_MS)
}

// A screen says which track it wants, or none.
export function setScene(scene: TrackId | null, fade = FADE_MS) {
  if (scene === state.scene) return
  set({ scene })
  // A track that can be heard fades out first. Anything else changes at once.
  if (wanted() !== state.track && state.track && !state.muted && !state.silenced && foreground) fadeOut(fade)
  else settle()
}

// Muted: the player stops, so other apps get their sound back. The choice stays for the session.
export function toggleMute() {
  // Stopped from outside: the tap plays again. The mute choice is not touched.
  const muted = state.silenced && !state.muted ? false : !state.muted
  set({ muted, silenced: false })
  if (muted) {
    quietly(() => player?.pause())
    settle()
  } else if (shouldPlay()) {
    loud(1)
    start()
  }
  if (state.track) announce()
}

// A tap on the record (Foxy, 10 Dec). Tucked in: the pill only comes out, the music goes on.
// A tap while the pill is out mutes or plays again.
export function tapRecord() {
  if (!state.track) return
  if (state.out) toggleMute()
  else announce()
}

// In the background the music waits. Back in front it goes on, unless it is muted.
AppState.addEventListener('change', (next) => {
  foreground = next === 'active'
  if (!foreground) {
    quietly(() => player?.pause())
    settle()
  } else if (shouldPlay()) {
    set({ silenced: false })
    start()
  }
})

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useMusic(): MusicState {
  return useSyncExternalStore(subscribe, () => state)
}
