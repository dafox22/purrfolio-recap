import { StyleSheet, Text, View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import Svg, { Circle, Line, Path } from 'react-native-svg'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { useScale } from '@/components/recap/screen'
import { BigText, Disc, DiscLabel, WarmLine } from '@/components/recap/story-bits'
import { colors, DESIGN_WIDTH, fonts } from '@/constants/theme'
import type { Story } from '@/utils/api'

// Story screen 7 (board F02_Early): a token bought this year whose holders grew three times or
// more since. The holders line runs over the full width, with a dot where the wallets joined.

type EarlyData = NonNullable<Story['early']>

const CONTENT_WIDTH = DESIGN_WIDTH - 48
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const CHART_HEIGHT = 196
const TOP = 8
const BOTTOM = 170
const GRID = [170, 128, 86, 44, 8]

const number = (value: number) => value.toLocaleString('en-US')

const drawFrames = { from: { width: 0 }, to: { width: '100%' as const } }

function HoldersLine({ early, width }: { early: EarlyData; width: number }) {
  const still = useReducedMotion()
  const unit = width / DESIGN_WIDTH
  const low = Math.min(...early.line)
  const high = Math.max(...early.line)
  const span = high - low || 1
  const last = Math.max(1, early.line.length - 1)
  const x = (index: number) => (index / last) * DESIGN_WIDTH
  const y = (value: number) => BOTTOM - ((value - low) / span) * (BOTTOM - TOP)
  const path = early.line.map((value, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)} ${y(value).toFixed(1)}`).join(' ')
  // The dot sits on the line, between the two points around the buy.
  const at = early.you * last
  const before = Math.min(last, Math.floor(at))
  const after = Math.min(last, before + 1)
  const youValue = early.line[before] + (early.line[after] - early.line[before]) * (at - before)
  const youX = Math.min(DESIGN_WIDTH - 24, Math.max(24, x(at)))
  const youY = y(youValue)
  return (
    <View style={{ width, height: CHART_HEIGHT * unit }}>
      <Svg width={width} height={CHART_HEIGHT * unit} viewBox={`0 0 ${DESIGN_WIDTH} ${CHART_HEIGHT}`} style={StyleSheet.absoluteFill}>
        {GRID.map((line) => (
          <Line key={line} x1={0} y1={line} x2={DESIGN_WIDTH} y2={line} stroke="rgba(255,248,231,0.13)" strokeWidth={1} />
        ))}
      </Svg>
      {/* The line is drawn from the left. */}
      <Animated.View
        style={[
          { height: CHART_HEIGHT * unit, overflow: 'hidden' },
          !still && { animationName: drawFrames, animationDuration: '1400ms', animationDelay: '500ms', animationTimingFunction: 'ease-in-out', animationFillMode: 'both' },
        ]}
      >
        <Svg width={width} height={CHART_HEIGHT * unit} viewBox={`0 0 ${DESIGN_WIDTH} ${CHART_HEIGHT}`}>
          <Path d={path} fill="none" stroke={colors.gold} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
        </Svg>
      </Animated.View>
      <Fade delay={1100} style={StyleSheet.absoluteFill}>
        <Svg width={width} height={CHART_HEIGHT * unit} viewBox={`0 0 ${DESIGN_WIDTH} ${CHART_HEIGHT}`}>
          <Circle cx={youX} cy={youY} r={7} fill={colors.silver} />
        </Svg>
        <Text style={[styles.you, { left: youX * unit - 30, top: (youY + 11) * unit }]}>You</Text>
      </Fade>
    </View>
  )
}

export function Early({ early }: { early: EarlyData }) {
  const scale = useScale()
  const width = CONTENT_WIDTH * scale
  return (
    <>
      <Voice text="you got in early on" size={31} delay={100} style={{ marginTop: 34 }} />
      <View style={{ height: 112 * scale, marginTop: 8 }}>
        <Rise delay={250} style={{ marginLeft: -5 }}>
          <BigText text={`$${early.symbol}`} size={106 * scale} width={width + 5} color={colors.gold} />
        </Rise>
        <View style={{ position: 'absolute', right: -8, top: 98 * scale }}>
          <Disc size={116 * scale} label={`${early.times} times more holders since ${MONTH_NAMES[early.month]}`}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.times, { fontSize: 44 * scale, lineHeight: 46 * scale, maxWidth: 100 * scale }]}>
              {early.times}x
            </Text>
            <DiscLabel text={`since ${MONTH_NAMES[early.month]}`} style={{ marginTop: 4, maxWidth: 96 * scale, textAlign: 'center' }} />
          </Disc>
        </View>
      </View>
      <WarmLine text="You saw it before the crowd did." style={{ marginTop: 26, maxWidth: 200 * scale }} />
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`The $${early.symbol} holders curve from about ${number(early.from)} to about ${number(early.to)} holders, with you marked where you joined.`}
        style={{ marginTop: 'auto', marginHorizontal: -24 }}
      >
        <HoldersLine early={early} width={DESIGN_WIDTH * scale} />
      </View>
      <Fade delay={1300} style={{ marginTop: 18 }}>
        <Text style={styles.fromTo}>
          from {number(early.from)} holders to {number(early.to)}
        </Text>
      </Fade>
      <View style={{ height: 24 }} />
    </>
  )
}

const styles = StyleSheet.create({
  times: { fontFamily: fonts.black, letterSpacing: -2.2, color: colors.ink, includeFontPadding: false },
  you: { position: 'absolute', width: 60, textAlign: 'center', fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.1, textTransform: 'uppercase', color: colors.silver },
  fromTo: { fontFamily: fonts.serif, fontSize: 24, lineHeight: 28, textAlign: 'center', color: colors.milk },
})
