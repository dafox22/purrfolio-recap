import { type ReactNode, useEffect, useRef } from 'react'
import { type GestureResponderEvent, StyleSheet, Text, View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import { NextArrow } from '@/components/recap/next-arrow'
import { Attribution, RecapScreen } from '@/components/recap/screen'
import { colors, fonts } from '@/constants/theme'
import { screenBox, setNext, setStage } from '../stage'

// The frame of a story part (mobile/components/recap/story-frame.tsx): the same places, the same
// change between parts and the same swipe. Only the progress column is not in here: it stands next
// to the frame on the website (shell.tsx), so the part, its step and "next" are told to the stage.

const SWIPE = 56
const frames = {
  enterUp: { from: { opacity: 0, transform: [{ translateY: 28 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } },
  enterDown: { from: { opacity: 0, transform: [{ translateY: -28 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } },
  leaveUp: { from: { opacity: 1, transform: [{ translateY: 0 }] }, to: { opacity: 0, transform: [{ translateY: -28 }] } },
  leaveDown: { from: { opacity: 1, transform: [{ translateY: 0 }] }, to: { opacity: 0, transform: [{ translateY: 28 }] } },
}
export const LEAVE_MS = 200
const ENTER_MS = 420
const ENTER_WAIT_MS = 60

export interface StoryPart {
  key: string
  node: ReactNode
}

interface StoryFrameProps {
  step: number
  steps?: number
  part?: number
  parts?: number
  fillMs?: number
  onNext?: () => void
  onBack: () => void
  current: StoryPart
  leaving?: boolean
  direction: 1 | -1
  source?: boolean
  note?: string
}

export function StoryFrame({ step, steps = 9, part = 1, parts = 1, fillMs = 0, onNext, onBack, current, leaving, direction, source = true, note }: StoryFrameProps) {
  const still = useReducedMotion()
  const from = useRef({ x: 0, y: 0 })
  const moved = (event: GestureResponderEvent) => {
    const { scale } = screenBox()
    return { dx: (event.nativeEvent.pageX - from.current.x) / scale, dy: (event.nativeEvent.pageY - from.current.y) / scale }
  }

  useEffect(() => {
    setNext(onNext ?? null)
  })
  useEffect(() => {
    setStage({ part: current.key, step, steps, from: (part - 1) / parts, to: part / parts, fillMs: still ? 0 : fillMs })
  }, [current.key, fillMs, part, parts, step, steps, still])
  // The picture of the part before says nothing about this one.
  useEffect(() => setStage({ saved: null }), [current.key])
  useEffect(
    () => () => {
      setNext(null)
      setStage({ part: null, step: 0, saved: null })
    },
    [],
  )

  return (
    <RecapScreen bar={false}>
      <View
        style={{ flex: 1 }}
        // Asked on every press, of a finger or of the mouse, and always answered no: only the place is kept.
        onStartShouldSetResponderCapture={(event) => {
          from.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY }
          return false
        }}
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
        <View style={styles.room} />
        <View style={{ flex: 1 }}>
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
  room: { height: 3 },
  source: { alignItems: 'flex-end' },
  note: { marginTop: -12, fontFamily: fonts.regular, fontSize: 11, lineHeight: 14, color: colors.quiet },
  footer: { paddingTop: 16, minHeight: 52, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
})
