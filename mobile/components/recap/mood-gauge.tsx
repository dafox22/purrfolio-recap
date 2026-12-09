import { useEffect, useMemo } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { cubicBezier, useAnimatedProps, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated'
import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg'
import { colors, easeOut, fonts } from '@/constants/theme'
import type { Mood } from '@/utils/api'

// The Fear & Greed gauge of one day (build notes, gauge rule, look C): a half ring of five equal
// blocks from fear to greed. The needle sweeps from FEAR to the day's value, every block it passes
// lights up, the blocks after it stay dim. The index number sits inside the result block.

const AnimatedPath = Animated.createAnimatedComponent(Path)

const WIDTH = 342
const HEIGHT = 178
const CX = 171
const CY = 150
const OUTER = 124
const INNER = 80
const BLOCK_DEG = 36
const DIM = 0.24
const NEEDLE = INNER - 8
const SWEEP_DELAY = 900
const SWEEP_MS = 1600
const SWEEP_CURVE = [0.65, 0, 0.35, 1] as const

const MOODS: { mood: Mood; word: string; color: string; from: number; to: number }[] = [
  { mood: 'extreme_fear', word: 'Extreme Fear', color: '#6E6A7A', from: 0, to: 30 },
  { mood: 'fear', word: 'Fear', color: '#C3CAD6', from: 31, to: 45 },
  { mood: 'neutral', word: 'Neutral', color: '#8F8899', from: 46, to: 55 },
  { mood: 'greed', word: 'Greed', color: '#FFC857', from: 56, to: 70 },
  { mood: 'extreme_greed', word: 'Extreme Greed', color: '#FFE3A3', from: 71, to: 100 },
]

// Angles run from 0 (the FEAR end, left) over the top to 180 (the GREED end, right).
function point(radius: number, degrees: number) {
  const angle = (degrees * Math.PI) / 180
  return `${(CX - radius * Math.cos(angle)).toFixed(1)} ${(CY - radius * Math.sin(angle)).toFixed(1)}`
}

function blockPath(index: number, outer = OUTER, inner = INNER) {
  const a = index * BLOCK_DEG
  const b = a + BLOCK_DEG
  return `M${point(outer, a)} A${outer} ${outer} 0 0 1 ${point(outer, b)} L${point(inner, b)} A${inner} ${inner} 0 0 0 ${point(inner, a)}z`
}

// Where the needle stops. The blocks are equally wide but the ranges are not, so the value keeps
// its place inside its own range: the needle always ends in the block the word names.
function needleAngle(value: number, block: number) {
  const range = MOODS[block]
  const share = (value - range.from + 0.5) / (range.to - range.from + 1)
  return (block + Math.min(0.88, Math.max(0.12, share))) * BLOCK_DEG
}

// How far into the sweep (0 to 1 of its time) the needle has covered this share of its way.
function timeAtShare(share: number) {
  const [x1, y1, x2, y2] = SWEEP_CURVE
  for (let step = 0; step <= 200; step++) {
    const u = step / 200
    const v = 1 - u
    const y = 3 * v * v * u * y1 + 3 * v * u * u * y2 + u * u * u
    if (y >= share) return 3 * v * v * u * x1 + 3 * v * u * u * x2 + u * u * u
  }
  return 1
}

function Block({ index, lit, delay, still }: { index: number; lit: boolean; delay: number; still: boolean }) {
  const opacity = useSharedValue(lit && still ? 1 : DIM)
  useEffect(() => {
    if (lit && !still) opacity.value = withDelay(delay, withTiming(1, { duration: 300 }))
  }, [delay, lit, opacity, still])
  const animatedProps = useAnimatedProps(() => ({ opacity: opacity.value }))
  return <AnimatedPath animatedProps={animatedProps} d={blockPath(index)} fill={MOODS[index].color} stroke={colors.ink} strokeWidth={1} strokeLinejoin="round" />
}

// A soft light behind the result block, in its own colour.
function Glow({ index, delay, still }: { index: number; delay: number; still: boolean }) {
  const opacity = useSharedValue(still ? 0.5 : 0)
  useEffect(() => {
    if (!still) opacity.value = withDelay(delay, withSequence(withTiming(0.9, { duration: 400 }), withTiming(0.5, { duration: 600 })))
  }, [delay, opacity, still])
  const animatedProps = useAnimatedProps(() => ({ opacity: opacity.value }))
  const d = blockPath(index)
  const color = MOODS[index].color
  return (
    <>
      {[22, 15, 9, 4].map((width) => (
        <AnimatedPath key={width} animatedProps={animatedProps} d={d} fill="none" stroke={color} strokeOpacity={0.16} strokeWidth={width} strokeLinejoin="round" />
      ))}
    </>
  )
}

export function moodWord(mood: Mood): string {
  return MOODS.find((item) => item.mood === mood)?.word ?? 'Neutral'
}

export function MoodGauge({ value, mood, width }: { value: number; mood: Mood; width: number }) {
  const still = useReducedMotion()
  const scale = width / WIDTH
  const block = Math.max(0, MOODS.findIndex((item) => item.mood === mood))
  const end = needleAngle(value, block)
  const sweepFrames = useMemo(() => ({ from: { transform: [{ rotate: '-90deg' }] }, to: { transform: [{ rotate: `${end - 90}deg` }] } }), [end])
  // Each block lights up when the needle reaches its first edge.
  const litAt = (index: number) => SWEEP_DELAY + SWEEP_MS * timeAtShare((index * BLOCK_DEG) / end)
  const landed = SWEEP_DELAY + SWEEP_MS
  const mid = ((block + 0.5) * BLOCK_DEG * Math.PI) / 180
  const numberAt = { x: CX - 102 * Math.cos(mid), y: CY - 102 * Math.sin(mid) }
  const size = 2 * NEEDLE * scale

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Fear and Greed index that day: ${value}, ${moodWord(mood)}.`} style={{ width, height: HEIGHT * scale }}>
      <Svg width={width} height={HEIGHT * scale} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
        <Glow index={block} delay={landed - 100} still={still} />
        {MOODS.map((item, index) => (
          <Block key={item.mood} index={index} lit={index <= block} delay={litAt(index)} still={still} />
        ))}
        <Circle cx={CX} cy={CY} r={8} fill={colors.milk} />
        <SvgText x={47} y={172} fill={colors.muted} fontSize={11} fontFamily={fonts.bold} letterSpacing={1.1}>
          FEAR
        </SvgText>
        <SvgText x={295} y={172} fill={colors.muted} fontSize={11} fontFamily={fonts.bold} letterSpacing={1.1} textAnchor="end">
          GREED
        </SvgText>
      </Svg>

      {/* The needle: a square around the hub that turns, with the needle on its upper half. */}
      <Animated.View
        pointerEvents="none"
        style={[
          { position: 'absolute', left: CX * scale - size / 2, top: CY * scale - size / 2, width: size, height: size },
          still
            ? { transform: [{ rotate: `${end - 90}deg` }] }
            : {
                animationName: sweepFrames,
                animationDuration: `${SWEEP_MS}ms`,
                animationDelay: `${SWEEP_DELAY}ms`,
                animationTimingFunction: cubicBezier(...SWEEP_CURVE),
                animationFillMode: 'both',
              },
        ]}
      >
        <View style={{ position: 'absolute', left: size / 2 - 2.5 * scale, top: 0, width: 5 * scale, height: size / 2, borderRadius: 2.5 * scale, backgroundColor: colors.milk }} />
      </Animated.View>

      <Animated.View
        pointerEvents="none"
        style={[
          styles.number,
          { left: numberAt.x * scale - 30, top: numberAt.y * scale - 15 },
          !still && {
            animationName: popFrames,
            animationDuration: '350ms',
            animationDelay: `${landed}ms`,
            animationTimingFunction: easeOut,
            animationFillMode: 'both',
          },
        ]}
      >
        <Text style={[styles.numberText, { fontSize: 20 * scale }]}>{value}</Text>
      </Animated.View>
    </View>
  )
}

const popFrames = { from: { opacity: 0, transform: [{ scale: 0.6 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } }

const styles = StyleSheet.create({
  number: { position: 'absolute', width: 60, height: 30, alignItems: 'center', justifyContent: 'center' },
  numberText: { fontFamily: fonts.black, letterSpacing: -0.4, color: colors.ink, includeFontPadding: false },
})
