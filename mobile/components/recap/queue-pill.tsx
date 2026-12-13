import { BlurView } from 'expo-blur'
import { useContext } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import { GroundContext } from '@/components/recap/screen'
import { colors, fonts } from '@/constants/theme'
import { countdownText } from '@/features/recap/poll'

// The pill of the loading screen (Foxy, 10 Dec): the place in line and how long the user has
// waited. It comes in under the progress dots when the recap is not ready after 5 s.
// Same smoked glass as the next arrow of the story: a dark see-through fill over a soft blur,
// with a thin Warm Milk ring on its inner edge.
// The place comes from the server. When it is not known the left side is not drawn: the pill
// then shows the time only, never a number that was made up.

const GLASS = 'rgba(12,10,18,0.42)'
const RING = 'rgba(255,248,231,0.4)'
const DIVIDER = 'rgba(255,248,231,0.18)'
const IN_MS = 500
const OUT_MS = 300
const inFrames = { from: { opacity: 0, transform: [{ translateY: 8 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } }

// 74 seconds is "1:14".
export const waitedText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`


interface QueuePillProps {
  // How many recaps are in line before this one. 0: it is this one's turn. Null: not known.
  ahead: number | null
  // Seconds since the loading began.
  waited: number
  // False: the pill is already known to the eye (the slow state), it does not slide in again.
  slideIn?: boolean
  // True: the recap is there, the pill fades away.
  gone?: boolean
  // A recap that waits for the next day: the right side counts down to its start instead of up.
  startsIn?: number
}

export function QueuePill({ ahead, waited, slideIn = true, gone = false, startsIn }: QueuePillProps) {
  const still = useReducedMotion()
  const ground = useContext(GroundContext)
  const turn = ahead === 0
  const place = ahead === null ? null : turn ? 'Sniffing' : `#${ahead.toLocaleString('en-US')}`
  const counting = startsIn !== undefined
  const timeLabel = counting ? 'Starts in' : 'Waiting'
  const time = counting ? countdownText(startsIn) : waitedText(waited)
  const left = counting ? Math.max(0, Math.floor(startsIn)) : waited
  const span = counting ? `Starts in ${Math.floor(left / 3600)} hours ${Math.floor(left / 60) % 60} minutes.` : `Waiting ${Math.floor(waited / 60)} minutes ${waited % 60} seconds.`
  const said = `${ahead === null ? '' : turn ? 'Your turn. ' : `In line, place ${ahead}. `}${span}`
  return (
    <Animated.View
      // A pill that has faded away is not there for a screen reader either.
      importantForAccessibility={gone ? 'no-hide-descendants' : 'auto'}
      style={[{ opacity: gone ? 0 : 1 }, !still && { transitionProperty: 'opacity', transitionDuration: OUT_MS }]}
    >
      <Animated.View
        accessible
        accessibilityLabel={said}
        style={[styles.pill, slideIn && !still && { animationName: inFrames, animationDuration: `${IN_MS}ms`, animationTimingFunction: 'ease-out', animationFillMode: 'both' }]}
      >
        {ground ? <BlurView blurTarget={ground} blurMethod="dimezisBlurViewSdk31Plus" tint="dark" intensity={14} blurReductionFactor={1} style={styles.layer} /> : null}
        {/* The fill and the ring are one view, so the glass and the ring share one outline. */}
        <View style={[styles.layer, styles.fill]} />
        {place === null ? null : (
          <>
            <View>
              <Text style={styles.label}>{turn ? 'Your turn' : 'In line'}</Text>
              <Text style={[styles.value, { color: colors.gold }]}>{place}</Text>
            </View>
            <View style={styles.divider} />
          </>
        )}
        <View>
          <Text style={styles.label}>{timeLabel}</Text>
          <Text style={[styles.value, counting ? styles.countdown : styles.time]}>{time}</Text>
        </View>
      </Animated.View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'stretch', paddingVertical: 10, paddingHorizontal: 18, borderRadius: 999, overflow: 'hidden' },
  layer: { ...StyleSheet.absoluteFill, borderRadius: 999, overflow: 'hidden' },
  fill: { backgroundColor: GLASS, borderWidth: 1, borderColor: RING },
  label: { fontFamily: fonts.bold, fontSize: 9, lineHeight: 12, letterSpacing: 0.9, textTransform: 'uppercase', color: colors.muted, includeFontPadding: false },
  value: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 27, fontVariant: ['tabular-nums'], includeFontPadding: false },
  // The time keeps its width while it counts, so the pill does not twitch.
  time: { color: colors.milk, minWidth: 50 },
  countdown: { color: colors.milk, minWidth: 104 },
  divider: { width: 1, marginHorizontal: 16, backgroundColor: DIVIDER },
})
