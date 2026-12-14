import { useMemo, useState } from 'react'
import { PanResponder, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useStill } from '@/components/recap/snapshot'
import Svg, { Circle, Line, Path } from 'react-native-svg'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { useScale } from '@/components/recap/screen'
import { BigText, Disc, DiscLabel, WarmLine } from '@/components/recap/story-bits'
import { colors, DESIGN_WIDTH, fonts } from '@/constants/theme'
import { earlyTexts } from '@/features/recap/story-texts'
import type { Story } from '@/utils/api'

// Story screen 7 (board F02_Early): a token bought this year whose holders grew three times or
// more since. The holders line runs over the full width, with a dot where the wallets joined.
// A finger on the chart reads the holders and the date under it.
// The words follow how early the buy was (earlyTexts): early, on the wave, or a token the wallets
// had before they bought it. That last one has no growth disc and no "You" dot: nobody knows
// when the token came.

type EarlyData = NonNullable<Story['early']>

const CONTENT_WIDTH = DESIGN_WIDTH - 48
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const CHART_HEIGHT = 196
const TOP = 8
const BOTTOM = 170
const GRID = [170, 128, 86, 44, 8]

const RECAP_YEAR = 2026
const PILL_WIDTH = 128

const number = (value: number) => value.toLocaleString('en-US')

// Three digits that count: 3,142 becomes 3,140. One digit more than the line under the chart,
// so the readout still moves where the curve is nearly flat.
function roundHolders(count: number): number {
  if (count < 1000) return Math.round(count)
  const unit = 10 ** (Math.floor(Math.log10(count)) - 2)
  return Math.round(count / unit) * unit
}

function dateWords(seconds: number): string {
  const date = new Date(seconds * 1000)
  const day = `${MONTH_NAMES[date.getMonth()].slice(0, 3)} ${date.getDate()}`
  return date.getFullYear() === RECAP_YEAR ? day : `${day}, ${date.getFullYear()}`
}

const drawFrames = { from: { width: 0 }, to: { width: '100%' as const } }

function HoldersLine({ early, width, you }: { early: EarlyData; width: number; you: boolean }) {
  const still = useStill()
  const unit = width / DESIGN_WIDTH
  const low = Math.min(...early.line)
  const high = Math.max(...early.line)
  const span = high - low || 1
  const last = Math.max(1, early.line.length - 1)
  // The points sit where their dates are, so a quiet stretch without a reading is as long as it
  // was. A story without dates spreads them evenly.
  const dates = early.dates && early.dates.length === early.line.length ? early.dates : null
  const time = dates ? dates[last] - dates[0] || 1 : last
  const x = (index: number) => ((dates ? dates[index] - dates[0] : index) / time) * DESIGN_WIDTH
  const y = (value: number) => BOTTOM - ((value - low) / span) * (BOTTOM - TOP)
  const path = early.line.map((value, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)} ${y(value).toFixed(1)}`).join(' ')
  // What the line says at a place across the chart, between the two points around it.
  const readAt = (across: number) => {
    let to = 1
    while (to < last && x(to) < across) to++
    const from = to - 1
    const room = x(to) - x(from)
    const part = room > 0 ? Math.min(1, Math.max(0, (across - x(from)) / room)) : 0
    return {
      value: early.line[from] + (early.line[to] - early.line[from]) * part,
      date: dates ? dates[from] + (dates[to] - dates[from]) * part : null,
    }
  }
  // The dot sits on the reading the wallets joined at.
  const youAcross = early.you * DESIGN_WIDTH
  const youValue = readAt(youAcross).value
  const youX = Math.min(DESIGN_WIDTH - 24, Math.max(24, youAcross))
  const youY = y(youValue)

  // The finger on the chart, in the units of the drawing. Null while nothing touches it.
  const [finger, setFinger] = useState<number | null>(null)
  // The chart runs from edge to edge, in the middle of the window.
  const left = (useWindowDimensions().width - width) / 2
  const touch = useMemo(() => {
    const move = (pageX: number) => setFinger(Math.min(DESIGN_WIDTH, Math.max(0, (pageX - left) / unit)))
    const stop = () => setFinger(null)
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: (_, gesture) => move(gesture.x0),
      onPanResponderMove: (_, gesture) => move(gesture.moveX),
      onPanResponderRelease: stop,
      // A swipe up or down still belongs to the story: the chart lets go.
      onPanResponderTerminationRequest: () => true,
      onPanResponderTerminate: stop,
    })
  }, [left, unit])
  // Close to the dot the finger snaps to it, so the readout there is the number the screen names.
  const held = you && finger !== null && Math.abs(finger - youAcross) < 8 ? youAcross : finger
  const read = held === null ? null : { ...readAt(held), today: held > DESIGN_WIDTH - 6 }

  return (
    <View style={{ width, height: CHART_HEIGHT * unit }} {...touch.panHandlers}>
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
      {you ? (
        <Fade delay={1100} style={StyleSheet.absoluteFill}>
          <Svg width={width} height={CHART_HEIGHT * unit} viewBox={`0 0 ${DESIGN_WIDTH} ${CHART_HEIGHT}`}>
            <Circle cx={youX} cy={youY} r={7} fill={colors.silver} />
          </Svg>
          <Text style={[styles.you, { left: youX * unit - 30, top: (youY + 11) * unit }]}>You</Text>
        </Fade>
      ) : null}
      {held !== null && read ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <View style={[styles.fingerLine, { left: held * unit - 0.5, top: -8 * unit, height: (BOTTOM + 8) * unit }]} />
          <View style={[styles.fingerDot, { left: held * unit - 8, top: y(read.value) * unit - 8 }]} />
          <View style={[styles.pill, { left: Math.min(width - PILL_WIDTH - 8, Math.max(8, held * unit - PILL_WIDTH / 2)), top: -50 * unit }]}>
            <Text numberOfLines={1} style={styles.pillValue}>
              {number(roundHolders(read.value))} holders
            </Text>
            {read.date !== null ? <Text style={styles.pillDate}>{read.today ? 'Today' : dateWords(read.date)}</Text> : null}
          </View>
        </View>
      ) : null}
    </View>
  )
}

export function Early({ early }: { early: EarlyData }) {
  const scale = useScale()
  const width = CONTENT_WIDTH * scale
  const texts = earlyTexts(early)
  return (
    <>
      <Voice text={texts.voice} size={texts.voice.length > 20 ? 29 : 31} delay={100} style={{ marginTop: 34 }} />
      <View style={{ height: 112 * scale, marginTop: 8 }}>
        <Rise delay={250} style={{ marginLeft: -5 }}>
          <BigText text={`$${early.symbol}`} size={106 * scale} width={width + 5} color={colors.gold} />
        </Rise>
        {texts.disc ? (
          <View style={{ position: 'absolute', right: -8, top: 98 * scale }}>
            <Disc size={116 * scale} label={`${early.times} times more holders since ${MONTH_NAMES[early.month]}`}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.times, { fontSize: 44 * scale, lineHeight: 46 * scale, maxWidth: 100 * scale }]}>
                {early.times}x
              </Text>
              <DiscLabel text={`since ${MONTH_NAMES[early.month]}`} style={{ marginTop: 4, maxWidth: 96 * scale, textAlign: 'center' }} />
            </Disc>
          </View>
        ) : null}
      </View>
      <WarmLine text={texts.warm} style={{ marginTop: 26, maxWidth: 200 * scale }} />
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={
          texts.disc
            ? `The $${early.symbol} holders curve from about ${number(early.from)} to about ${number(early.to)} holders, with you marked where you joined.`
            : `The $${early.symbol} holders curve, up to about ${number(early.to)} holders today.`
        }
        style={{ marginTop: 'auto', marginHorizontal: -24 }}
      >
        <HoldersLine early={early} width={DESIGN_WIDTH * scale} you={texts.disc} />
      </View>
      <Fade delay={1300} style={{ marginTop: 18 }}>
        <Text style={styles.fromTo}>{texts.line}</Text>
      </Fade>
      <View style={{ height: 24 }} />
    </>
  )
}

const styles = StyleSheet.create({
  times: { fontFamily: fonts.black, letterSpacing: -2.2, color: colors.ink, includeFontPadding: false },
  you: { position: 'absolute', width: 60, textAlign: 'center', fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.1, textTransform: 'uppercase', color: colors.silver },
  fingerLine: { position: 'absolute', width: 1, backgroundColor: 'rgba(255,248,231,0.45)' },
  fingerDot: { position: 'absolute', width: 16, height: 16, borderRadius: 8, backgroundColor: colors.gold, borderWidth: 3, borderColor: colors.milk },
  pill: { position: 'absolute', width: PILL_WIDTH, paddingVertical: 6, borderRadius: 12, alignItems: 'center', backgroundColor: colors.milk, boxShadow: '0 10px 24px rgba(0,0,0,0.45)' },
  pillValue: { fontFamily: fonts.black, fontSize: 14, lineHeight: 18, letterSpacing: -0.2, color: colors.ink },
  pillDate: { fontFamily: fonts.bold, fontSize: 10, lineHeight: 13, letterSpacing: 0.8, textTransform: 'uppercase', color: 'rgba(22,19,29,0.55)' },
  fromTo: { fontFamily: fonts.serif, fontSize: 24, lineHeight: 28, textAlign: 'center', color: colors.milk },
})
