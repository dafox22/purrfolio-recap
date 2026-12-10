import { StyleSheet, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useStill } from '@/components/recap/snapshot'
import { Heatmap } from '@/components/recap/heatmap'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { useScale } from '@/components/recap/screen'
import { BigText, Disc, DiscLabel, SerifLine, useCountUp, WarmLine } from '@/components/recap/story-bits'
import { colors, DESIGN_WIDTH, easeOut, fonts } from '@/constants/theme'
import type { Mood, Story } from '@/utils/api'

// Story screen 2, part 1 (board F02_HeatA): on how many days of the year the wallets traded, the
// year as one square per day, and the busiest day hour by hour. The hours, the line under them
// and the mood all belong to that one day (not to an average), so a gold disc names it (Foxy, 10 Dec).

type ActivityData = NonNullable<Story['activity']>

const CONTENT_WIDTH = DESIGN_WIDTH - 48
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
// Foxy's lines for the number of active days. Under 75 days is the grass line (Foxy, 10 Dec: 53
// days is not "a lot"; the limit was 50).
function warmLine(days: number) {
  if (days < 75) return 'You touched a lot of grass.'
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
  const still = useStill()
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
  const hourly = activity.hourly
  const date = `${MONTH_NAMES[busy.month]} ${busy.day}`
  return (
    <>
      <Voice text="this year you traded on" size={31} delay={100} style={{ marginTop: 34 }} />
      <View style={{ height: 176 * scale, marginTop: 8 }}>
        <Rise delay={250} style={{ marginLeft: -10 }}>
          <BigText text={String(shown)} fitText={String(activity.activeDays)} label={`${activity.activeDays}`} size={210 * scale} width={width + 10} />
        </Rise>
        {/* Only with the hours under the calendar: under 3 trades there is no busiest day to speak of. */}
        {hourly ? (
          <View style={{ position: 'absolute', right: -10, top: 162 * scale }}>
            <Disc size={118 * scale} label={`busiest day ${date}`}>
              <DiscLabel text="busiest day" style={{ fontSize: 10, letterSpacing: 0.9 }} />
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.discDate, { fontSize: 31 * scale, lineHeight: 34 * scale, maxWidth: 100 * scale }]}>
                {MONTHS_SHORT[busy.month]} {busy.day}
              </Text>
            </Disc>
          </View>
        ) : null}
      </View>
      <SerifLine text={activity.activeDays === 1 ? 'day' : 'days'} size={44 * scale} style={{ marginTop: 18 }} />
      <WarmLine text={warmLine(activity.activeDays)} />

      <Fade delay={400} style={{ marginTop: 'auto' }}>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Your 2026 as a calendar, one square per day, on ${activity.activeDays} days you traded. The more trades on a day, the brighter its square. ${date}, your busiest day, shines the most and is circled in gold.`}
        >
          <Heatmap days={activity.days} width={width} ring />
        </View>
      </Fade>
      <Fade delay={800} style={styles.tradesRow}>
        <Text style={styles.tradesNumber}>{activity.trades}</Text>
        <Text style={styles.tradesWord}>{activity.trades === 1 ? 'trade' : 'trades'}</Text>
      </Fade>
      {/* Under 3 trades on the busiest day there is nothing to show hour by hour. */}
      {hourly ? (
        <>
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={`Your busiest day, ${date}, hour by hour. Busiest at ${hourWord(hourly.topHour)}, ${hourly.topHourTrades} trades in that hour alone.`}
            style={{ marginTop: 24 }}
          >
            <HourBars hours={hourly.hours} topHour={hourly.topHour} width={width} />
          </View>
          <Fade delay={1200}>
            {/* One row: a long date or a big number makes the font smaller instead of wrapping. */}
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.busiest}>
              You were busiest at <Text style={styles.gold}>{hourWord(hourly.topHour)}</Text> on <Text style={styles.gold}>{date}</Text> with{' '}
              <Text style={styles.gold}>
                {hourly.topHourTrades} {hourly.topHourTrades === 1 ? 'trade' : 'trades'}
              </Text>
              .
            </Text>
            {hourly.mood ? <Text style={styles.quiet}>{moodLine(hourly.mood)}</Text> : null}
          </Fade>
        </>
      ) : (
        <View style={{ height: 24 }} />
      )}
    </>
  )
}

const styles = StyleSheet.create({
  discDate: { fontFamily: fonts.black, letterSpacing: -1.4, color: colors.ink, includeFontPadding: false, marginTop: 2 },
  tradesRow: { marginTop: 4, flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  tradesNumber: { fontFamily: fonts.black, fontSize: 18, letterSpacing: -0.5, color: colors.gold },
  tradesWord: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
  hourLabel: { position: 'absolute', bottom: 0, fontFamily: fonts.regular, fontSize: 10, color: colors.quiet },
  busiest: { marginTop: 8, fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.milk },
  gold: { fontFamily: fonts.bold, color: colors.gold },
  quiet: { marginTop: 4, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted },
})
