import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import { MoodGauge, moodWord } from '@/components/recap/mood-gauge'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { useScale } from '@/components/recap/screen'
import { colors, DESIGN_WIDTH, easeOut, fonts } from '@/constants/theme'
import type { Story } from '@/utils/api'

// Story screen 1, the first trade of the year (board F02_First): the ticker in giant gold, a gold
// disc with the date and the time, the weekday, and the Fear & Greed of that day as a gauge.

type FirstTradeData = NonNullable<Story['first']>

const YEAR = 2026
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const HERO_SIZE = 150
const HERO_ROOMY = 1.3
const HERO_LEADING = 0.8
const CONTENT_WIDTH = DESIGN_WIDTH - 48
const ROLL_MS = 1100
const MINUTE_MS = 60_000

const two = (value: number) => String(value).padStart(2, '0')

// The disc rolls like a clock from 1 January 00:00 to the moment of the trade.
function useRoll(minutes: number) {
  const still = useReducedMotion()
  const [shown, setShown] = useState(still ? minutes : 0)
  useEffect(() => {
    if (still) return
    let frame = 0
    const started = Date.now()
    const tick = () => {
      const share = Math.min(1, (Date.now() - started) / ROLL_MS)
      setShown(Math.round(minutes * (1 - Math.pow(1 - share, 3))))
      if (share < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [minutes, still])
  return still ? minutes : shown
}

// The ticker as big as the board draws "$JUP", smaller when a longer one would not fit the row.
function Ticker({ text, width, size }: { text: string; width: number; size: number }) {
  const [fit, setFit] = useState<number | null>(null)
  const font = { fontFamily: fonts.black, letterSpacing: size * -0.06, includeFontPadding: false, color: colors.gold }
  const shown = fit ?? size
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={text}>
      {/* Measured once at full size on a row that never wraps. */}
      <Text
        style={[font, styles.measure, { fontSize: size, lineHeight: size * HERO_ROOMY }]}
        onTextLayout={(event) => {
          const measured = event.nativeEvent.lines[0]?.width
          if (measured) setFit(Math.floor(size * Math.min(1, width / measured)))
        }}
      >
        {text}
      </Text>
      {/* Android cuts glyphs at a tight line box, so the line is roomy and pulled in by margins. */}
      <Text
        numberOfLines={1}
        style={[
          font,
          {
            width: width + size,
            fontSize: shown,
            letterSpacing: shown * -0.06,
            lineHeight: shown * HERO_ROOMY,
            marginVertical: (shown * (HERO_LEADING - HERO_ROOMY)) / 2,
            opacity: fit === null ? 0 : 1,
          },
        ]}
      >
        {text}
      </Text>
    </View>
  )
}

const popFrames = {
  from: { opacity: 0, transform: [{ scale: 0.4 }, { rotate: '-20deg' }] },
  to: { opacity: 1, transform: [{ scale: 1 }, { rotate: '-6deg' }] },
}
const floatFrames = { from: { transform: [{ translateY: 0 }] }, to: { transform: [{ translateY: -8 }] } }

function DateDisc({ first, size }: { first: FirstTradeData; size: number }) {
  const still = useReducedMotion()
  const start = Date.UTC(YEAR, 0, 1)
  const minutes = Math.max(0, Math.round((Date.UTC(YEAR, first.month, first.day, first.hour, first.minute) - start) / MINUTE_MS))
  const at = new Date(start + useRoll(minutes) * MINUTE_MS)
  return (
    <Animated.View
      accessible
      accessibilityLabel={`${MONTH_NAMES[first.month]} ${first.day} at ${two(first.hour)}:${two(first.minute)}`}
      style={!still && { animationName: floatFrames, animationDuration: '4500ms', animationDelay: '1250ms', animationTimingFunction: 'ease-in-out', animationIterationCount: 'infinite', animationDirection: 'alternate' }}
    >
      <Animated.View
        style={[
          styles.disc,
          { width: size, height: size, borderRadius: size / 2 },
          still
            ? { transform: [{ rotate: '-6deg' }] }
            : { animationName: popFrames, animationDuration: '500ms', animationDelay: '750ms', animationTimingFunction: easeOut, animationFillMode: 'both' },
        ]}
      >
        <Text style={styles.discDate}>
          {MONTHS[at.getUTCMonth()]} {at.getUTCDate()}
        </Text>
        <Text style={[styles.discTime, { fontSize: size * 0.275, lineHeight: size * 0.3 }]}>
          {two(at.getUTCHours())}:{two(at.getUTCMinutes())}
        </Text>
      </Animated.View>
    </Animated.View>
  )
}

export function FirstTrade({ first }: { first: FirstTradeData }) {
  const scale = useScale()
  const heroSize = HERO_SIZE * scale
  return (
    <>
      <Voice text="your first trade of the year" size={31} delay={100} style={{ marginTop: 34 }} />
      <View style={{ height: 160 * scale, marginTop: 8 }}>
        <Rise delay={250} style={{ marginLeft: -8 }}>
          <Ticker text={`$${first.symbol}`} width={CONTENT_WIDTH * scale + 8} size={heroSize} />
        </Rise>
        <View style={{ position: 'absolute', right: -8, top: 142 * scale }}>
          <DateDisc first={first} size={124 * scale} />
        </View>
      </View>
      <Fade delay={500} style={{ marginTop: 26, maxWidth: 200 * scale }}>
        <Text style={[styles.weekday, { fontSize: 44 * scale, lineHeight: 46 * scale }]}>on a {WEEKDAYS[first.weekday]}</Text>
      </Fade>
      {/* Real Coingecko data or nothing: a day without an index leaves this place empty. */}
      {first.mood ? (
        <Fade delay={700} style={{ marginTop: 'auto', alignItems: 'center' }}>
          <Text style={styles.gaugeLabel}>Fear & Greed that day</Text>
          <MoodGauge value={first.mood.value} mood={first.mood.mood} width={CONTENT_WIDTH * scale} />
          <Text style={[styles.mood, { fontSize: 34 * scale, lineHeight: 40 * scale }]}>{moodWord(first.mood.mood)}</Text>
        </Fade>
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  measure: { position: 'absolute', left: 0, top: 0, width: 4000, opacity: 0 },
  disc: {
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 22 },
    elevation: 14,
  },
  discDate: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1.2, color: colors.ink },
  discTime: { fontFamily: fonts.black, letterSpacing: -1.4, color: colors.ink, marginTop: 2, includeFontPadding: false },
  weekday: { fontFamily: fonts.serif, color: colors.milk },
  gaugeLabel: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.1, textTransform: 'uppercase', color: colors.muted, marginBottom: 10 },
  mood: { fontFamily: fonts.black, letterSpacing: -1, color: colors.gold, marginTop: -4, includeFontPadding: false },
})
