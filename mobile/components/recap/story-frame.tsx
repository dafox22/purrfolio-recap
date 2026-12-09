import { PropsWithChildren, useMemo } from 'react'
import { PanResponder, Pressable, StyleSheet, View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import { ArrowIcon } from '@/components/recap/buttons'
import { Attribution, RecapScreen } from '@/components/recap/screen'
import { colors } from '@/constants/theme'

// The frame of every story part (build notes, sections 2 and 3): the thin progress line on top,
// the part itself, and the footer with the round arrow on the left and the data source on the
// right. Swipe up or the arrow is the next part, swipe down is one part back.

// One step per story screen, the card is step 9.
export const STORY_STEPS = 9
const SWIPE = 56

const nudgeFrames = { '0%': { transform: [{ translateY: -2 }] }, '50%': { transform: [{ translateY: 3 }] }, '100%': { transform: [{ translateY: -2 }] } }
const enterFrames = { from: { opacity: 0, transform: [{ translateY: 28 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } }

interface StoryFrameProps {
  // 1 is the first story screen.
  step: number
  // For a screen with several parts: which part shows, and how many there are.
  part?: number
  parts?: number
  // Left out while there is no next part to go to: the arrow is then not drawn.
  onNext?: () => void
  onBack: () => void
}

export function StoryFrame({ step, part = 1, parts = 1, onNext, onBack, children }: PropsWithChildren<StoryFrameProps>) {
  const still = useReducedMotion()
  const swipe = useMemo(
    () =>
      PanResponder.create({
        // Only a clearly vertical drag is a swipe, so taps and sideways moves reach the part.
        onMoveShouldSetPanResponder: (_, move) => Math.abs(move.dy) > 14 && Math.abs(move.dy) > Math.abs(move.dx) * 1.5,
        onPanResponderRelease: (_, move) => {
          if (move.dy < -SWIPE) onNext?.()
          else if (move.dy > SWIPE) onBack()
        },
      }),
    [onBack, onNext],
  )
  return (
    <RecapScreen bar={false}>
      <View style={{ flex: 1 }} {...swipe.panHandlers}>
        <View style={styles.progress} accessible accessibilityRole="progressbar" accessibilityLabel={`Screen ${step} of ${STORY_STEPS}`}>
          {Array.from({ length: STORY_STEPS }, (_, index) => (
            <View key={index} style={styles.step}>
              {index + 1 <= step ? <View style={[styles.stepDone, index + 1 === step && { width: `${(part / parts) * 100}%` }]} /> : null}
            </View>
          ))}
        </View>
        <Animated.View
          style={[
            { flex: 1 },
            !still && { animationName: enterFrames, animationDuration: '500ms', animationTimingFunction: 'ease-out', animationFillMode: 'both' },
          ]}
        >
          {children}
          <View style={styles.footer}>
            {onNext ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Next" hitSlop={8} onPress={onNext} style={({ pressed }) => [styles.arrow, pressed && { opacity: 0.75 }]}>
                <Animated.View
                  style={!still && { animationName: nudgeFrames, animationDuration: '1600ms', animationTimingFunction: 'ease-in-out', animationIterationCount: 'infinite' }}
                >
                  <ArrowIcon size={22} down />
                </Animated.View>
              </Pressable>
            ) : (
              <View />
            )}
            <Attribution />
          </View>
        </Animated.View>
      </View>
    </RecapScreen>
  )
}

const styles = StyleSheet.create({
  progress: { flexDirection: 'row', gap: 4 },
  step: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,248,231,0.22)', overflow: 'hidden' },
  stepDone: { height: '100%', width: '100%', borderRadius: 2, backgroundColor: colors.milk },
  footer: { marginTop: 'auto', paddingTop: 16, minHeight: 52, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  arrow: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.milk, alignItems: 'center', justifyContent: 'center' },
})
