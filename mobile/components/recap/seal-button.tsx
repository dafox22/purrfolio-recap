import { BlurView } from 'expo-blur'
import { useContext } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import { GroundContext } from '@/components/recap/screen'
import { colors, fonts } from '@/constants/theme'
import type { SealPhase } from '@/features/recap/seal'

// "Seal it onchain", the main button of the goal screen (build notes, section 8). Gold, with a
// small seal, the size of the milk pill. While the wallet is open, and while Solana confirms,
// it turns into smoked glass (the glass of the next arrow) with a pulsing gold dot.

const GLASS = 'rgba(12,10,18,0.42)'
const RING = 'rgba(255,248,231,0.4)'
const pulseFrames = { from: { opacity: 1, transform: [{ scale: 1 }] }, to: { opacity: 0.35, transform: [{ scale: 0.7 }] } }

// A small seal: a round stamp with two ribbon ends.
function SealIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M12 14.5a6 6 0 1 0 0-12 6 6 0 0 0 0 12z" />
      <Path d="M8.6 13.4L7 21.5l5-3 5 3-1.6-8.1" />
    </Svg>
  )
}

export function SealButton({ phase, disabled, onPress }: { phase: SealPhase; disabled?: boolean; onPress: () => void }) {
  const still = useReducedMotion()
  const ground = useContext(GroundContext)
  if (phase === 'idle') {
    return (
      <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.pill, styles.gold, disabled ? { opacity: 0.4 } : pressed && { opacity: 0.75 }]}>
        <SealIcon />
        <Text style={styles.goldText}>Seal it onchain</Text>
      </Pressable>
    )
  }
  return (
    <View accessible accessibilityRole="button" accessibilityState={{ busy: true, disabled: true }} accessibilityLiveRegion="polite" style={styles.pill}>
      {ground ? <BlurView blurTarget={ground} blurMethod="dimezisBlurViewSdk31Plus" tint="dark" intensity={14} blurReductionFactor={1} style={styles.layer} /> : null}
      {/* The fill and the ring are one view, so the glass and the ring share one outline. */}
      <View style={[styles.layer, styles.fill]} />
      <Animated.View style={[styles.dot, !still && { animationName: pulseFrames, animationDuration: '800ms', animationTimingFunction: 'ease-in-out', animationIterationCount: 'infinite', animationDirection: 'alternate' }]} />
      <Text style={styles.glassText}>{phase === 'wallet' ? 'Check your wallet' : 'Sealing your goal'}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  pill: { height: 58, borderRadius: 29, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  gold: { backgroundColor: colors.gold },
  goldText: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
  layer: { ...StyleSheet.absoluteFill, borderRadius: 29, overflow: 'hidden' },
  fill: { backgroundColor: GLASS, borderWidth: 1, borderColor: RING },
  dot: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: colors.gold },
  glassText: { fontFamily: fonts.bold, fontSize: 17, color: colors.milk },
})
