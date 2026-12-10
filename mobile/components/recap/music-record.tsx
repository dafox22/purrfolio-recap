import { usePathname } from 'expo-router'
import { useEffect } from 'react'
import { Pressable, StyleSheet, Text } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle, Path } from 'react-native-svg'
import { useScale } from '@/components/recap/screen'
import { colors, fonts } from '@/constants/theme'
import { setScene, tapRecord, toggleMute, useMusic } from '@/features/music/music'
import { TRACKS, trackOf } from '@/features/music/tracks'

// The music indicator (boards C70_music_load and C71_music_story): a small record at the top
// right of every screen with music. It sits mostly off the right edge. When a track starts it
// slides out as a pill with the song name and its author under it, and slides back after about
// 3 s, also when the screen changes meanwhile. A tap brings the pill out, a tap on the record
// while the pill is out mutes.
// It is drawn once, above all screens, so it stays in place while screens and parts change.

// The disc is drawn on a 30 px board and shown a little bigger (Foxy, 10 Dec).
const DISC = 30
const SHOWN = 36
// The record turns once in this time while music plays.
const TURN_MS = 2400
// The touch area reaches past the disc: a finger at the very edge of the screen has to hit it.
// 20 px to the left, 12 above and below, 7 to the right (off the screen when tucked in).
const TOUCH_LEFT = 20
const TOUCH_UP = 12
const TOUCH_RIGHT = 7
// The pill is 5 px bigger than the disc on each side, plus its 1 px border.
const PILL_PAD = 6
// Tucked in, this much of the disc is past the right edge of the screen (16 of 36 px show).
const HIDDEN = 20
// The top edge of the pill. On the story screens: 17 px under the room on top where the progress line was. On the
// screens with the brand bar (Foxy, 10 Dec): under the line of the bar, so it does not cross it.
const UNDER_PROGRESS = 17
const UNDER_BAR = 58
const MOVE_MS = 400
// The pill moves this far to the left when it comes out: its right edge then stands on the
// side margin of the screens (24 px), in line with the end of the bar.
const SLIDE = 50
// Muted, the disc and the words of the pill go grey.
const MUTED_OPACITY = 0.45
const SLIDE_MS = 600

const spinFrames = { from: { transform: [{ rotate: '0deg' }] }, to: { transform: [{ rotate: '360deg' }] } }
const comeFrames = { from: { opacity: 0 }, to: { opacity: 1 } }

const C = DISC / 2
const at = (angle: number, radius: number) => {
  const turn = (angle * Math.PI) / 180
  return `${(C + radius * Math.sin(turn)).toFixed(2)} ${(C - radius * Math.cos(turn)).toFixed(2)}`
}
// Two soft shine wedges on opposite sides, each 56 degrees wide and brightest in its middle
// (20% milk). They make the spin visible. Drawn as thin slices, each a little brighter or darker.
const SLICE = 4
const SHINE = [20, 200].flatMap((start) =>
  Array.from({ length: 56 / SLICE }, (_, index) => {
    const from = start + index * SLICE
    const middle = index * SLICE + SLICE / 2
    return { d: `M ${C} ${C} L ${at(from, C)} A ${C} ${C} 0 0 1 ${at(from + SLICE, C)} Z`, opacity: 0.2 * (1 - Math.abs(middle - 28) / 28) }
  }),
)
// Fine grooves like an LP: a thin ring every 2.2 px. The ones under the label are left out.
const GROOVES = [8.55, 10.75, 12.95]

// Only ink, milk and gold: a black disc with grooves, a thin gold rim, the shine, and a small
// milk label in the exact middle with a gold ring around it. No hole dot.
function Disc({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${DISC} ${DISC}`}>
      <Circle cx={C} cy={C} r={C} fill="#0B0A0F" />
      {GROOVES.map((radius) => (
        <Circle key={radius} cx={C} cy={C} r={radius} fill="none" stroke={colors.milk} strokeOpacity={0.1} strokeWidth={0.5} />
      ))}
      {SHINE.map((slice) => (
        <Path key={slice.d} d={slice.d} fill={colors.milk} fillOpacity={slice.opacity} />
      ))}
      <Circle cx={C} cy={C} r={C - 0.5} fill="none" stroke={colors.gold} strokeWidth={1} />
      <Circle cx={C} cy={C} r={5.75} fill="none" stroke={colors.gold} strokeWidth={1.5} />
      <Circle cx={C} cy={C} r={5} fill={colors.milk} />
    </Svg>
  )
}

export function MusicRecord() {
  const pathname = usePathname()
  const insets = useSafeAreaInsets()
  const scale = useScale()
  const still = useReducedMotion()
  const music = useMusic()

  // The screen on show says which track it wants.
  useEffect(() => {
    setScene(trackOf(pathname))
  }, [pathname])

  // No record on a silent screen, and none for a track without a file.
  if (music.scene === null || music.track === null) return null
  const { out } = music
  // Stopped from outside looks like muted: the record stands still and a tap plays again.
  const muted = music.muted || music.silenced
  // The story screens have no brand bar (their progress is the column on the right edge).
  const top = pathname === '/story' ? insets.top + 20 + UNDER_PROGRESS * scale : insets.top + UNDER_BAR
  // Hard spaces: Android can drop the last word of a text that sets its own width in a row.
  const hard = (text: string) => text.replace(/ /g, ' ')
  const song = TRACKS[music.track]
  // With reduced motion the pill does not slide, it only fades.
  const show = { opacity: out ? 1 : 0, transitionProperty: 'opacity' as const, transitionDuration: still ? 300 : SLIDE_MS - 150 }
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.place,
        { right: -(HIDDEN + TOUCH_RIGHT) * scale, transform: [{ translateY: top - (TOUCH_UP - PILL_PAD) * scale }] },
        !still && { transitionProperty: 'transform', transitionDuration: MOVE_MS, transitionTimingFunction: 'ease-in-out' },
        { animationName: comeFrames, animationDuration: '400ms', animationFillMode: 'both' },
      ]}
    >
      <Animated.View
        pointerEvents="box-none"
        style={[styles.row, !still && { transform: [{ translateX: out ? -SLIDE * scale : 0 }], transitionProperty: 'transform', transitionDuration: SLIDE_MS, transitionTimingFunction: 'ease-in-out' }]}
      >
        <Animated.View pointerEvents="none" style={[styles.pill, { top: (TOUCH_UP - PILL_PAD) * scale, bottom: (TOUCH_UP - PILL_PAD) * scale, right: (TOUCH_RIGHT - PILL_PAD) * scale }, show]} />
        {/* 10 px between the name and the disc: the touch area of the disc lies over the gap. */}
        <Animated.View pointerEvents="none" style={[{ paddingLeft: 15 * scale, marginRight: (10 - TOUCH_LEFT) * scale }, show]}>
          <Text numberOfLines={1} style={[styles.title, { fontSize: 13 * scale, maxWidth: 252 * scale }, muted && styles.grey]}>
            {hard(song.title)}
          </Text>
          {/* Under the name: who made it. */}
          <Text numberOfLines={1} style={[styles.by, { fontSize: 11 * scale, maxWidth: 252 * scale }, muted && styles.grey]}>
            {hard(`by ${song.by}`)}
          </Text>
        </Animated.View>
        {/* The record takes its own touches: a tap here is not a swipe and does not reach the screen. */}
        <Pressable
          onPress={tapRecord}
          accessibilityRole="button"
          accessibilityLabel={muted ? 'Play music' : 'Mute music'}
          // A screen reader mutes in one step: it has no use for the pill coming out first.
          accessibilityActions={[{ name: 'activate' }]}
          onAccessibilityAction={toggleMute}
          accessibilityHint={`${song.title} by ${song.by}`}
          style={{ paddingLeft: TOUCH_LEFT * scale, paddingVertical: TOUCH_UP * scale, paddingRight: TOUCH_RIGHT * scale }}
        >
          <Animated.View
            style={[
              { opacity: muted ? MUTED_OPACITY : 1 },
              !still && { animationName: spinFrames, animationDuration: `${TURN_MS}ms`, animationTimingFunction: 'linear', animationIterationCount: 'infinite', animationPlayState: muted ? 'paused' : 'running' },
            ]}
          >
            <Disc size={SHOWN * scale} />
          </Animated.View>
        </Pressable>
      </Animated.View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  place: { position: 'absolute', top: 0 },
  row: { flexDirection: 'row', alignItems: 'center' },
  pill: { position: 'absolute', left: 0, borderRadius: 30, borderWidth: 1, borderColor: 'rgba(255,200,87,0.45)', backgroundColor: 'rgba(22,19,29,0.92)' },
  title: { fontFamily: fonts.bold, color: colors.milk, includeFontPadding: false },
  by: { fontFamily: fonts.regular, color: colors.muted, includeFontPadding: false, marginTop: 2 },
  grey: { opacity: MUTED_OPACITY },
})
