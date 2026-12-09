import { StyleSheet, Text, View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import Svg, { Rect } from 'react-native-svg'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { useScale } from '@/components/recap/screen'
import { BigText, SerifLine, useCountUp, WarmLine } from '@/components/recap/story-bits'
import { colors, DESIGN_WIDTH, easeOut, fonts } from '@/constants/theme'
import type { Mood, Story } from '@/utils/api'

// Story screen 2, part 1 (board F02_HeatA): on how many days of the year the wallets traded, the
// year as one square per day, and the busiest day hour by hour.

type ActivityData = NonNullable<Story['activity']>

const CONTENT_WIDTH = DESIGN_WIDTH - 48
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const ROWS = 7
const SQUARE = 5.2
const HOT = '#FFF3D1'
// Brightness against the wallet's own busiest day: under 10%, 20%, 35%, 50%, 75%, and above.
const STEPS: [number, number][] = [
  [0.1, 0.16],
  [0.2, 0.3],
  [0.35, 0.46],
  [0.5, 0.64],
  [0.75, 0.84],
  [Infinity, 1],
]

// Foxy's lines for the number of active days.
function warmLine(days: number) {
  if (days < 50) return 'You touched a lot of grass.'
  if (days <= 200) return 'You showed up. A lot.'
  return 'Do you ever touch grass?'
}

function hourWord(hour: number) {
  return `${hour % 12 === 0 ? 12 : hour % 12} ${hour < 12 ? 'AM' : 'PM'}`
}

function moodLine(mood: Mood) {
  if (mood === 'neutral') return 'The whole market was neutral that day.'
  return `The whole market was in ${mood.replace('_', ' ')} that day.`
}

// One square per day of the year, in columns of seven from 1 January.
function Heatmap({ days, busiest, width }: { days: number[]; busiest: number; width: number }) {
  const columns = Math.ceil(days.length / ROWS)
  const unit = width / CONTENT_WIDTH
  const step = (CONTENT_WIDTH - SQUARE) / (columns - 1)
  const top = Math.max(1, days[busiest])
  const place = (index: number) => ({ x: Math.floor(index / ROWS) * step, y: (index % ROWS) * 6.56 })
  const hot = place(busiest)
  const height = (ROWS - 1) * 6.56 + SQUARE + 4
  return (
    <Svg width={width} height={height * unit} viewBox={`-2 -2 ${CONTENT_WIDTH + 4} ${height}`}>
      {days.map((count, index) => {
        if (index === busiest) return null
        const { x, y } = place(index)
        if (count === 0) return <Rect key={index} x={x} y={y} width={SQUARE} height={SQUARE} rx={1.3} fill="rgba(255,248,231,0.09)" />
        const opacity = STEPS.find(([limit]) => count / top < limit)?.[1] ?? 1
        return (
          <Rect key={index} x={x} y={y} width={SQUARE} height={SQUARE} rx={1.3} fill={colors.gold} fillOpacity={opacity} stroke={opacity === 1 ? colors.gold : undefined} strokeOpacity={0.3} strokeWidth={opacity === 1 ? 2.4 : 0} />
        )
      })}
      {/* The busiest day: white hot, with a glow and a thin gold ring. */}
      <Rect x={hot.x - 2.4} y={hot.y - 2.4} width={SQUARE + 4.8} height={SQUARE + 4.8} rx={3} fill={HOT} fillOpacity={0.22} />
      <Rect x={hot.x} y={hot.y} width={SQUARE} height={SQUARE} rx={1.3} fill={HOT} />
      <Rect x={hot.x - 3.2} y={hot.y - 3.2} width={SQUARE + 6.4} height={SQUARE + 6.4} rx={3} fill="none" stroke={colors.gold} strokeWidth={1.4} />
    </Svg>
  )
}

const growFrames = { from: { transform: [{ scaleY: 0 }] }, to: { transform: [{ scaleY: 1 }] } }
const HOUR_LABELS: [number, string][] = [
  [0, '12a'],
  [6, '6a'],
  [12, '12p'],
  [18, '6p'],
  [23, '11p'],
]

// The busiest day hour by hour: 24 bars, the busiest hour in gold.
function HourBars({ hours, topHour, width }: { hours: number[]; topHour: number; width: number }) {
  const still = useReducedMotion()
  const unit = width / CONTENT_WIDTH
  const top = Math.max(1, hours[topHour])
  return (
    <View style={{ width, height: 104 * unit }}>
      {hours.map((count, hour) => {
        const height = count === 0 ? 4 : 6 + (count / top) * 74
        return (
          <Animated.View
            key={hour}
            style={[
              {
                position: 'absolute',
                left: (1.5 + hour * 14.25) * unit,
                bottom: 18 * unit,
                width: 11.25 * unit,
                height: height * unit,
                borderRadius: 3,
                backgroundColor: hour === topHour ? colors.gold : count === 0 ? 'rgba(255,248,231,0.13)' : 'rgba(255,248,231,0.32)',
                transformOrigin: 'bottom',
              },
              !still && { animationName: growFrames, animationDuration: '500ms', animationDelay: `${1000 + hour * 30}ms`, animationTimingFunction: easeOut, animationFillMode: 'both' },
            ]}
          />
        )
      })}
      {HOUR_LABELS.map(([hour, label]) => (
        <Text key={label} style={[styles.hourLabel, hour === 23 ? { right: 0 } : { left: hour * 14.25 * unit }]}>
          {label}
        </Text>
      ))}
    </View>
  )
}

export function Days({ activity }: { activity: ActivityData }) {
  const scale = useScale()
  const width = CONTENT_WIDTH * scale
  const shown = useCountUp(activity.activeDays)
  const busy = activity.busiest
  const date = `${MONTH_NAMES[busy.month]} ${busy.day}`
  return (
    <>
      <Voice text="this year you traded on" size={31} delay={100} style={{ marginTop: 34 }} />
      <View style={{ height: 176 * scale, marginTop: 8 }}>
        <Rise delay={250} style={{ marginLeft: -10 }}>
          <BigText text={String(shown)} fitText={String(activity.activeDays)} label={`${activity.activeDays}`} size={210 * scale} width={width + 10} />
        </Rise>
      </View>
      <SerifLine text={activity.activeDays === 1 ? 'day' : 'days'} size={44 * scale} style={{ marginTop: 18 }} />
      <WarmLine text={warmLine(activity.activeDays)} />

      <Fade delay={400} style={{ marginTop: 'auto' }}>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Your 2026 as a calendar, one square per day, on ${activity.activeDays} days you traded. The more trades on a day, the brighter its square. ${date}, your busiest day, shines the most and is circled in gold.`}
        >
          <Heatmap days={activity.days} busiest={busy.index} width={width + 4 * scale} />
        </View>
      </Fade>
      <Fade delay={800} style={styles.tradesRow}>
        <Text style={styles.tradesNumber}>{activity.trades}</Text>
        <Text style={styles.tradesWord}>{activity.trades === 1 ? 'trade' : 'trades'}</Text>
      </Fade>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Your busiest day, ${date}, hour by hour. Busiest at ${hourWord(busy.topHour)}, ${busy.topHourTrades} trades in that hour alone.`}
        style={{ marginTop: 24 }}
      >
        <HourBars hours={busy.hours} topHour={busy.topHour} width={width} />
      </View>
      <Fade delay={1200}>
        {/* One row: a long date or a big number makes the font smaller instead of wrapping. */}
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.busiest}>
          You were busiest at <Text style={styles.gold}>{hourWord(busy.topHour)}</Text> on <Text style={styles.gold}>{date}</Text> with{' '}
          <Text style={styles.gold}>
            {busy.topHourTrades} {busy.topHourTrades === 1 ? 'trade' : 'trades'}
          </Text>
          .
        </Text>
        {busy.mood ? <Text style={styles.quiet}>{moodLine(busy.mood)}</Text> : null}
      </Fade>
    </>
  )
}

const styles = StyleSheet.create({
  tradesRow: { marginTop: 4, flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  tradesNumber: { fontFamily: fonts.black, fontSize: 18, letterSpacing: -0.5, color: colors.gold },
  tradesWord: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
  hourLabel: { position: 'absolute', bottom: 0, fontFamily: fonts.regular, fontSize: 10, color: colors.quiet },
  busiest: { marginTop: 8, fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.milk },
  gold: { fontFamily: fonts.bold, color: colors.gold },
  quiet: { marginTop: 4, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted },
})
