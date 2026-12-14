// The music of the recap, in one place: the name and the author the record shows, and the audio file.
// A track with `file: null` plays nothing and shows no record. Never put a placeholder sound here.
// The audio files are not under the license of this repo, see the README.

export type TrackId = 'loading' | 'story'

export interface Track {
  title: string
  by: string
  file: number | null
  // The pill with the name comes out this long after the track starts. None: at once.
  pillAfterMs?: number
}

// Builds 1 to 3 shipped without music while the approval was pending (Foxy, 10 Dec). The music is
// back from build 4 (Foxy, 14 Dec: the approval came). To ship without it again, set both files
// to `null` and put MODIFY_AUDIO_SETTINGS back into `blockedPermissions` in app.json.
export const TRACKS: Record<TrackId, Track> = {
  // 0a, while the recap is read. It loops.
  loading: { title: 'Elevator music', by: 'Nassau of Lyrailie', file: require('@/assets/music/loading-elevator.mp3') },
  // From the intro to the end. It loops (Claude's choice, the song is short; not confirmed by Foxy).
  story: { title: 'Solana summer theme song', by: 'Maurice', file: require('@/assets/music/story-solana.mp3'), pillAfterMs: 350 },
}

// Which track a screen asks for, by its route. The opener and the side screens are silent.
export function trackOf(pathname: string): TrackId | null {
  if (pathname === '/loading') return 'loading'
  if (pathname === '/recap' || pathname === '/story' || pathname === '/end') return 'story'
  return null
}
