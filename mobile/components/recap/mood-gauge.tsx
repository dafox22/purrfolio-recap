import { useEffect, useMemo } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { cubicBezier, useAnimatedProps, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated'
import { useStill } from '@/components/recap/snapshot'
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg'
import { colors, easeOut, fonts } from '@/constants/theme'
import type { Mood } from '@/utils/api'

// The Fear & Greed gauge (build notes, gauge rule, look C): a half ring of blocks from fear to
// greed. The needle sweeps from FEAR to the result, every block it passes lights up, and the
// result sits as a number inside its block.
// - DayMoodGauge (screen 1): the index of one day on five equal blocks. Blocks after the value
//   stay dim, like an unfilled speedometer.
// - MoodDaysGauge (screen 2b): blocks sized by the share of active days in each mood.

const AnimatedPath = Animated.createAnimatedComponent(Path)
const AnimatedG = Animated.createAnimatedComponent(G)

const WIDTH = 342
const HEIGHT = 178
const CX = 171
const CY = 150
const OUTER = 124
const INNER = 80
const MID = (OUTER + INNER) / 2
const DIM = 0.24
const NEEDLE = INNER - 8
const SWEEP_DELAY = 900
const SWEEP_MS = 1600
const SWEEP_CURVE = [0.65, 0, 0.35, 1] as const
const LANDED = SWEEP_DELAY + SWEEP_MS

export const MOODS: { mood: Mood; word: string; from: number; to: number }[] = [
  { mood: 'extreme_fear', word: 'Extreme Fear', from: 0, to: 30 },
  { mood: 'fear', word: 'Fear', from: 31, to: 45 },
  { mood: 'neutral', word: 'Neutral', from: 46, to: 55 },
  { mood: 'greed', word: 'Greed', from: 56, to: 70 },
  { mood: 'extreme_greed', word: 'Extreme Greed', from: 71, to: 100 },
]

export function moodWord(mood: Mood): string {
  return MOODS.find((item) => item.mood === mood)?.word ?? 'Neutral'
}

interface Block {
  // Where the block starts and ends, in degrees from the FEAR end (0) to the GREED end (180).
  from: number
  to: number
  color: string
  // A small label inside the block, like "18%".
  text?: string
  textColor?: string
  // When the block lights up, in ms from the start. Left out: it stays dim.
  litAt?: number
}

function point(radius: number, degrees: number) {
  const angle = (degrees * Math.PI) / 180
  return { x: CX - radius * Math.cos(angle), y: CY - radius * Math.sin(angle) }
}

function blockPath(block: Block) {
  const p = (radius: number, degrees: number) => {
    const at = point(radius, degrees)
    return `${at.x.toFixed(1)} ${at.y.toFixed(1)}`
  }
  return `M${p(OUTER, block.from)} A${OUTER} ${OUTER} 0 0 1 ${p(OUTER, block.to)} L${p(INNER, block.to)} A${INNER} ${INNER} 0 0 0 ${p(INNER, block.from)}z`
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

// When the needle, on its way to `end`, reaches this angle.
function passAt(angle: number, end: number) {
  return SWEEP_DELAY + SWEEP_MS * timeAtShare(Math.min(1, angle / end))
}

function BlockShape({ block, still }: { block: Block; still: boolean }) {
  const lit = block.litAt !== undefined
  const opacity = useSharedValue(lit && still ? 1 : DIM)
  useEffect(() => {
    if (lit && !still) opacity.value = withDelay(block.litAt ?? 0, withTiming(1, { duration: 300 }))
  }, [block.litAt, lit, opacity, still])
  const animatedProps = useAnimatedProps(() => ({ opacity: opacity.value }))
  const at = point(MID, (block.from + block.to) / 2)
  return (
    <AnimatedG animatedProps={animatedProps}>
      <Path d={blockPath(block)} fill={block.color} stroke={colors.ink} strokeWidth={1} strokeLinejoin="round" />
      {block.text ? (
        <SvgText x={at.x} y={at.y + 5} fill={block.textColor ?? colors.ink} fontSize={14} fontFamily={fonts.black} letterSpacing={-0.3} textAnchor="middle">
          {block.text}
        </SvgText>
      ) : null}
    </AnimatedG>
  )
}

// A soft light behind the result block, in its own colour.
function Glow({ block, still }: { block: Block; still: boolean }) {
  const opacity = useSharedValue(still ? 0.5 : 0)
  useEffect(() => {
    if (!still) opacity.value = withDelay(LANDED - 100, withSequence(withTiming(0.9, { duration: 400 }), withTiming(0.5, { duration: 600 })))
  }, [opacity, still])
  const animatedProps = useAnimatedProps(() => ({ opacity: opacity.value }))
  const d = blockPath(block)
  return (
    <>
      {[22, 15, 9, 4].map((width) => (
        <AnimatedPath key={width} animatedProps={animatedProps} d={d} fill="none" stroke={block.color} strokeOpacity={0.16} strokeWidth={width} strokeLinejoin="round" />
      ))}
    </>
  )
}

const popFrames = { from: { opacity: 0, transform: [{ scale: 0.6 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } }

interface GaugeProps {
  blocks: Block[]
  // The block the needle ends in, where the needle stops, and the number shown inside the block.
  result: number
  needle: number
  resultText: string
  width: number
  label: string
}

function Gauge({ blocks, result, needle, resultText, width, label }: GaugeProps) {
  const still = useStill()
  const scale = width / WIDTH
  const sweepFrames = useMemo(() => ({ from: { transform: [{ rotate: '-90deg' }] }, to: { transform: [{ rotate: `${needle - 90}deg` }] } }), [needle])
  const numberAt = point(MID, (blocks[result].from + blocks[result].to) / 2)
  const size = 2 * NEEDLE * scale
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width, height: HEIGHT * scale }}>
      <Svg width={width} height={HEIGHT * scale} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
        <Glow block={blocks[result]} still={still} />
        {blocks.map((block, index) => (block.to - block.from > 0.05 ? <BlockShape key={index} block={block} still={still} /> : null))}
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
            ? { transform: [{ rotate: `${needle - 90}deg` }] }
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
          { left: numberAt.x * scale - 40, top: numberAt.y * scale - 15 },
          !still && { animationName: popFrames, animationDuration: '350ms', animationDelay: `${LANDED}ms`, animationTimingFunction: easeOut, animationFillMode: 'both' },
        ]}
      >
        <Text style={[styles.numberText, { fontSize: 20 * scale }]}>{resultText}</Text>
      </Animated.View>
    </View>
  )
}

const DAY_COLORS = ['#6E6A7A', '#C3CAD6', '#8F8899', '#FFC857', '#FFE3A3']

// Screen 1: the index of one day.
export function DayMoodGauge({ value, mood, width }: { value: number; mood: Mood; width: number }) {
  const result = Math.max(0, MOODS.findIndex((item) => item.mood === mood))
  // The blocks are equally wide but the ranges are not, so the value keeps its place inside its
  // own range: the needle always ends in the block the word names.
  const range = MOODS[result]
  const share = (value - range.from + 0.5) / (range.to - range.from + 1)
  const needle = (result + Math.min(0.88, Math.max(0.12, share))) * 36
  const blocks: Block[] = DAY_COLORS.map((color, index) => ({
    from: index * 36,
    to: (index + 1) * 36,
    color,
    litAt: index <= result ? passAt(index * 36, needle) : undefined,
  }))
  return <Gauge blocks={blocks} result={result} needle={needle} resultText={String(value)} width={width} label={`Fear and Greed index that day: ${value}, ${moodWord(mood)}.`} />
}

// From the biggest share to the smallest.
const SHARE_COLORS = ['#FFC857', '#EFCF8C', '#C8BBA0', '#8F8899', '#5E5A68']
const SHARE_TEXT = [colors.ink, colors.ink, colors.ink, colors.milk, colors.milk]
// The scale is fixed: five equal blocks from extreme fear to extreme greed.
const BLOCK_DEG = 36

// Whole percents of each count that add up to 100 (largest remainders get the spare points).
export function toPercents(counts: number[]): number[] {
  const total = counts.reduce((sum, count) => sum + count, 0)
  if (total === 0) return counts.map(() => 0)
  const exact = counts.map((count) => (count / total) * 100)
  const percents = exact.map(Math.floor)
  let spare = 100 - percents.reduce((sum, value) => sum + value, 0)
  const byRemainder = exact.map((value, index) => ({ index, rest: value - Math.floor(value) })).sort((a, b) => b.rest - a.rest)
  for (let i = 0; spare > 0 && i < byRemainder.length; i++, spare--) percents[byRemainder[i].index]++
  return percents
}

// The mood with the most active days. Equal counts: the one nearer to the fear end.
export function topMood(counts: number[]): number {
  let top = 0
  for (let index = 1; index < counts.length; index++) if (counts[index] > counts[top]) top = index
  return top
}

// The blocks of screen 2b: five equal blocks in the order fear to greed, so the needle stands
// where that mood sits on a Fear & Greed dial (fear left of the middle, greed right of it).
// The share of days is the number inside a block and its colour, gold for the biggest.
function shareBlocks(counts: number[], percents: number[], result: number) {
  const bySize = counts.map((count, index) => ({ count, index })).sort((a, b) => b.count - a.count || a.index - b.index)
  const rank = new Map(bySize.map((item, position) => [item.index, position]))
  const needle = (result + 0.5) * BLOCK_DEG
  const blocks: Block[] = counts.map((count, index) => {
    const position = rank.get(index) ?? 4
    const from = index * BLOCK_DEG
    // A mood without a single active day stays dim and has no number.
    const lit = index <= result ? passAt(from, needle) : LANDED + 150 + 150 * (index - result - 1)
    return {
      from,
      to: from + BLOCK_DEG,
      color: SHARE_COLORS[position],
      text: index !== result && count > 0 ? `${percents[index]}%` : undefined,
      textColor: SHARE_TEXT[position],
      // Up to the result: when the needle passes. After it: one by one once the needle has landed.
      litAt: count > 0 ? lit : undefined,
    }
  })
  return { blocks, needle }
}

// Screen 2b: the active days by market mood. `counts` runs from extreme fear to extreme greed.
export function MoodDaysGauge({ counts, width }: { counts: number[]; width: number }) {
  const percents = toPercents(counts)
  const result = topMood(counts)
  const { blocks, needle } = shareBlocks(counts, percents, result)
  const label = `A speedometer of your mood days: ${MOODS.map((item, index) => `${item.word.toLowerCase()} ${percents[index]} percent`).join(', ')}. The needle points at ${MOODS[result].word.toLowerCase()}.`
  return <Gauge blocks={blocks} result={result} needle={needle} resultText={`${percents[result]}%`} width={width} label={label} />
}

const styles = StyleSheet.create({
  number: { position: 'absolute', width: 80, height: 30, alignItems: 'center', justifyContent: 'center' },
  numberText: { fontFamily: fonts.black, letterSpacing: -0.4, color: colors.ink, includeFontPadding: false },
})
