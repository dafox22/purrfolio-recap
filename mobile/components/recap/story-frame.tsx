import { ReactNode, useMemo, useRef } from 'react'
import { GestureResponderEvent, StyleSheet, Text, View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import { NextArrow } from '@/components/recap/next-arrow'
import { Attribution, RecapScreen } from '@/components/recap/screen'
import { colors, fonts } from '@/constants/theme'

// The frame of every story part (build notes, sections 2 and 3): the thin progress line on top,
// the part itself, and the footer with the round arrow on the left and the data source on the
// right. Swipe up or the arrow is the next part, swipe down is one part back.
// The step of the part on show fills like a loading bar while the motion of the part plays
// (Foxy, 10 Dec). Nothing moves on when it is full.

// One step per story screen. A wallet with all of them has 9, the card is step 9.
const ALL_STEPS = 9
const SWIPE = 56

// The change between parts, in two steps: the part on show fades out and moves 28 px away
// (0.2 s), then the new one is built and fades in from 28 px on the other side (0.42 s). Going
// back runs the other way. The new part is built while nothing moves, so its building does not
// make the change stutter, and two parts are never drawn over each other.
const frames = {
  enterUp: { from: { opacity: 0, transform: [{ translateY: 28 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } },
  enterDown: { from: { opacity: 0, transform: [{ translateY: -28 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } },
  leaveUp: { from: { opacity: 1, transform: [{ translateY: 0 }] }, to: { opacity: 0, transform: [{ translateY: -28 }] } },
  leaveDown: { from: { opacity: 1, transform: [{ translateY: 0 }] }, to: { opacity: 0, transform: [{ translateY: 28 }] } },
}
export const LEAVE_MS = 200
const ENTER_MS = 420
// The new part waits this long before it shows: its building is over by then.
const ENTER_WAIT_MS = 60

export interface StoryPart {
  key: string
  node: ReactNode
}

// The step of the part on show: it grows from where the part before it ended to where this
// part ends, in the time the motion of the part takes.
function StepFill({ from, to, ms }: { from: number; to: number; ms: number }) {
  const still = useReducedMotion()
  const grow = useMemo(() => ({ from: { transform: [{ scaleX: from }] }, to: { transform: [{ scaleX: to }] } }), [from, to])
  return (
    <Animated.View
      style={[
        styles.stepDone,
        { transformOrigin: 'left center', transform: [{ scaleX: to }] },
        !still && ms > 0 && { animationName: grow, animationDuration: `${ms}ms`, animationDelay: `${ENTER_WAIT_MS}ms`, animationTimingFunction: 'linear', animationFillMode: 'both' },
      ]}
    />
  )
}

interface StoryFrameProps {
  // 1 is the first story screen.
  step: number
  // How many story screens this wallet gets: a screen without data is left out, and the
  // progress line then has one step less, so it is full on the last screen.
  steps?: number
  // For a screen with several parts: which part shows, and how many there are.
  part?: number
  parts?: number
  // How long the motion of the part on show takes: its step fills in this time. None: it is full at once.
  fillMs?: number
  // Left out while there is no next part to go to: the arrow is then not drawn.
  onNext?: () => void
  onBack: () => void
  // The part that shows. `leaving`: it is on its way out (for LEAVE_MS before a change).
  current: StoryPart
  leaving?: boolean
  // 1 when the last move went forward, -1 when it went back.
  direction: 1 | -1
  // False on a part that shows no data: no data source line.
  source?: boolean
  // A short line under the data source, on the screens that need one.
  note?: string
}

export function StoryFrame({ step, steps = ALL_STEPS, part = 1, parts = 1, fillMs = 0, onNext, onBack, current, leaving, direction, source = true, note }: StoryFrameProps) {
  const still = useReducedMotion()
  // Where the finger went down. It is kept here and not in a swipe object made anew on every
  // change of part: that lost the swipe that was under way, so quick swipes went missing.
  const from = useRef({ x: 0, y: 0 })
  const moved = (event: GestureResponderEvent) => ({ dx: event.nativeEvent.pageX - from.current.x, dy: event.nativeEvent.pageY - from.current.y })
  return (
    <RecapScreen bar={false}>
      <View
        style={{ flex: 1 }}
        onTouchStart={(event) => {
          if (event.nativeEvent.touches.length === 1) from.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY }
        }}
        // Only a clearly vertical drag is a swipe, so taps and sideways moves reach the part.
        onMoveShouldSetResponder={(event) => {
          const { dx, dy } = moved(event)
          return Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx) * 1.5
        }}
        onResponderRelease={(event) => {
          const { dy } = moved(event)
          if (dy < -SWIPE) onNext?.()
          else if (dy > SWIPE) onBack()
        }}
      >
        <View style={styles.progress} accessible accessibilityRole="progressbar" accessibilityLabel={`Screen ${step} of ${steps}`}>
          {Array.from({ length: steps }, (_, index) => (
            <View key={index} style={styles.step}>
              {/* The key is the part's own, so the step of a new part fills from its start. */}
              {index + 1 < step ? <View style={styles.stepDone} /> : index + 1 === step ? <StepFill key={current.key} from={(part - 1) / parts} to={part / parts} ms={fillMs} /> : null}
            </View>
          ))}
        </View>
        <View style={{ flex: 1 }}>
          {/* The key is the part's own, so a new part is a new view and comes in from the start. */}
          <Animated.View
            key={current.key}
            pointerEvents={leaving ? 'none' : 'auto'}
            style={[
              { flex: 1 },
              !still &&
                (leaving
                  ? { animationName: direction === 1 ? frames.leaveUp : frames.leaveDown, animationDuration: `${LEAVE_MS}ms`, animationTimingFunction: 'ease-in', animationFillMode: 'both' }
                  : {
                      animationName: direction === 1 ? frames.enterUp : frames.enterDown,
                      animationDuration: `${ENTER_MS}ms`,
                      animationDelay: `${ENTER_WAIT_MS}ms`,
                      animationTimingFunction: 'ease-out',
                      animationFillMode: 'both',
                    }),
            ]}
          >
            {current.node}
          </Animated.View>
        </View>
        <View style={styles.footer}>
          {onNext ? <NextArrow onPress={onNext} /> : <View />}
          {source ? (
            <View style={styles.source}>
              <Attribution />
              {note ? <Text style={styles.note}>{note}</Text> : null}
            </View>
          ) : null}
        </View>
      </View>
    </RecapScreen>
  )
}

const styles = StyleSheet.create({
  progress: { flexDirection: 'row', gap: 4 },
  step: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,248,231,0.22)', overflow: 'hidden' },
  stepDone: { height: '100%', width: '100%', borderRadius: 2, backgroundColor: colors.milk },
  source: { alignItems: 'flex-end' },
  // The data source row is tall for the finger: the note moves up to sit right under its words.
  note: { marginTop: -12, fontFamily: fonts.regular, fontSize: 11, lineHeight: 14, color: colors.quiet },
  footer: { paddingTop: 16, minHeight: 52, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
})
