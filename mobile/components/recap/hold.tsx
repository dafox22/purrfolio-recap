import { StyleSheet, Text, View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import Svg, { Rect } from 'react-native-svg'
import { Rise, Voice } from '@/components/recap/motion'
import { useScale } from '@/components/recap/screen'
import { BigText, Disc, DiscLabel, SerifLine, useCountUp, WarmLine } from '@/components/recap/story-bits'
import { colors, DESIGN_WIDTH, fonts } from '@/constants/theme'
import type { Story } from '@/utils/api'

// Story screen 4 (boards F02_Held and V02_HeldShort): the longest hold, one square per day held.

type HoldData = NonNullable<Story['hold']>

const CONTENT_WIDTH = DESIGN_WIDTH - 48
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
// From this many days on a hold is a long one.
const LONG_HOLD_DAYS = 30
const SQUARE = 9
const STEP = 11.2
// As many columns as fit the width, so the last one is not cut off.
const COLUMNS = Math.floor((CONTENT_WIDTH - SQUARE) / STEP) + 1
// The days of 2026, the year of the recap.
const YEAR_DAYS = 365
const EMPTY = 'rgba(255,248,231,0.12)'
// Squares that almost fill the width grow up to this much, so the right edge lines up like the left.
const MAX_GROW = 1.15

const wipeFrames = { from: { width: 0 }, to: { width: '100%' as const } }

// One square per day, in columns from the top left. The last day held is milk. After it come
// empty squares for the days left to the end of the year (Foxy, 10 Dec), so the hold can be
// read against the rest of the year.
function DaySquares({ days, left, width }: { days: number; left: number; width: number }) {
  const still = useReducedMotion()
  const all = days + left
  // Seven rows on the boards. More squares than fit in seven rows get more rows, so the size stays.
  const rows = Math.max(7, Math.ceil(all / COLUMNS))
  const columns = Math.ceil(all / rows)
  const height = (rows - 1) * STEP + SQUARE
  // The squares as drawn, from the left edge of the first column to the right edge of the last.
  const across = (columns - 1) * STEP + SQUARE
  // A short hold late in the year has few columns: those stay small and on the left.
  const grow = CONTENT_WIDTH / across <= MAX_GROW ? CONTENT_WIDTH / across : 1
  const unit = (width / CONTENT_WIDTH) * grow
  return (
    <View style={{ height: height * unit }}>
      {/* The squares come in from the left, one column after another. */}
      <Animated.View
        style={[
          { overflow: 'hidden', height: height * unit },
          !still && { animationName: wipeFrames, animationDuration: `${300 + columns * 25}ms`, animationDelay: '400ms', animationTimingFunction: 'linear', animationFillMode: 'both' },
        ]}
      >
        <Svg width={across * unit} height={height * unit} viewBox={`0 0 ${across} ${height}`}>
          {Array.from({ length: all }, (_, index) => (
            <Rect
              key={index}
              x={Math.floor(index / rows) * STEP}
              y={(index % rows) * STEP}
              width={SQUARE}
              height={SQUARE}
              rx={2.4}
              fill={index >= days ? EMPTY : index === days - 1 ? colors.milk : colors.gold}
            />
          ))}
        </Svg>
      </Animated.View>
    </View>
  )
}

export function Hold({ hold }: { hold: HoldData }) {
  const scale = useScale()
  const width = CONTENT_WIDTH * scale
  const shown = useCountUp(hold.days)
  const long = hold.days >= LONG_HOLD_DAYS
  // "Since" reads as still held, so the disc is only there for a token that was not sold.
  const disc = hold.held && long
  const words = `${hold.days === 1 ? 'day' : 'days'} holding $${hold.symbol}`
  // The days of the year after the last day of the hold. A story from before the server sent
  // that day has none.
  const left = hold.to === undefined ? 0 : Math.max(0, YEAR_DAYS - 1 - hold.to)
  return (
    <>
      <Voice text={disc ? 'the one you did not let go' : 'the longest you held on was'} size={disc ? 31 : 29} delay={100} style={{ marginTop: 34 }} />
      <View style={{ height: 184 * scale, marginTop: 8 }}>
        <Rise delay={250} style={{ marginLeft: -10 }}>
          <BigText text={String(shown)} fitText={String(hold.days)} label={`${hold.days} ${words}`} size={216 * scale} width={width + 10} />
        </Rise>
        {disc ? (
          <View style={{ position: 'absolute', right: -10, top: 162 * scale }}>
            <Disc size={118 * scale} label={`since ${MONTHS[hold.month]}`}>
              <DiscLabel text="since" />
              <Text style={[styles.month, { fontSize: 40 * scale, lineHeight: 42 * scale }]}>{MONTHS[hold.month]}</Text>
            </Disc>
          </View>
        ) : null}
      </View>
      <SerifLine text={words} size={44 * scale} style={{ marginTop: 30, maxWidth: disc ? 200 * scale : undefined }} />
      <WarmLine text={long ? 'Patience looks good on you.' : 'Swing mode on?'} />
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${hold.days} gold squares, one for every day you held $${hold.symbol}, from ${MONTHS[hold.month]}. The last one, white, is the last day.${left > 0 ? ` After it ${left} empty squares, the days left to the end of the year.` : ''}`}
        style={{ marginTop: 'auto' }}
      >
        <DaySquares days={hold.days} left={left} width={width} />
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  month: { fontFamily: fonts.black, letterSpacing: -2, color: colors.ink, includeFontPadding: false, marginTop: 2 },
})
