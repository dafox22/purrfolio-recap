import { BlurView } from 'expo-blur'
import { useContext } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import { GroundContext } from '@/components/recap/screen'
import { colors } from '@/constants/theme'

// The round next arrow, bottom left on every story part (Foxy, 10 Dec): a 48 px circle of dark
// smoked glass with a thin Warm Milk ring on its inner edge and a thin arrow down. It does not
// move. A tap does the same as a swipe up.

const SIZE = 48
const ARROW = 23
const GLASS = 'rgba(12,10,18,0.42)'
const GLASS_PRESSED = 'rgba(40,36,52,0.6)'
const RING = 'rgba(255,248,231,0.4)'
// The blur behind the glass. False draws only the see-through fill.
const BLUR = true

export function NextArrow({ onPress }: { onPress: () => void }) {
  const still = useReducedMotion()
  const ground = useContext(GroundContext)
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Next" hitSlop={8} onPress={onPress} style={styles.touch}>
      {({ pressed }) => (
        <Animated.View style={[styles.glass, { transform: [{ scale: pressed ? 0.95 : 1 }] }, !still && { transitionProperty: 'transform', transitionDuration: 90 }]}>
          {BLUR && ground ? <BlurView blurTarget={ground} blurMethod="dimezisBlurViewSdk31Plus" tint="dark" intensity={14} blurReductionFactor={1} style={styles.layer} /> : null}
          {/* The fill and the ring are one view, so the glass and the ring share one outline. */}
          <View style={[styles.layer, styles.fill, pressed && { backgroundColor: GLASS_PRESSED }]} />
          <Svg width={ARROW} height={ARROW} viewBox="0 0 24 24" fill="none" stroke={colors.milk} strokeWidth={(1.6 * 24) / ARROW} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M12 4.5v15M5.5 13l6.5 6.5 6.5-6.5" />
          </Svg>
        </Animated.View>
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  touch: { width: SIZE, height: SIZE },
  glass: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  layer: { ...StyleSheet.absoluteFill, borderRadius: SIZE / 2, overflow: 'hidden' },
  fill: { backgroundColor: GLASS, borderWidth: 1, borderColor: RING },
})
