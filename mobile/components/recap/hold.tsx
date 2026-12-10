import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useStill } from '@/components/recap/snapshot'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { Rise, Voice } from '@/components/recap/motion'
import { useScale } from '@/components/recap/screen'
import { BigText, Disc, DiscLabel, SerifLine, useCountUp, WarmLine } from '@/components/recap/story-bits'
import { colors, DESIGN_WIDTH, fonts } from '@/constants/theme'
import type { Story } from '@/utils/api'

// Story screen 4 (boards F02_Held and V02_HeldShort): the longest hold, drawn on the twelve months
// of the year (Foxy, 10 Dec; before: one square per day held).

type HoldData = NonNullable<Story['hold']>

const CONTENT_WIDTH = DESIGN_WIDTH - 48
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']
// The days of the months of 2026, the year of the recap.
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
const RECAP_YEAR = 2026
// From this many days on a hold is a long one.
const LONG_HOLD_DAYS = 30

// The month chart, in points of the boards. The widths grow with the screen, the heights do not.
const GAP = 4
const BLOCK = (CONTENT_WIDTH - 11 * GAP) / 12
const BLOCK_HEIGHT = 40
const RADIUS = 4
// A mark stands this far out of the blocks, toward its label.
const MARK_OUT = 7
const TICK = 1.5
const END_MARK = 2.5
// A label: the small capitals and the value under them.
const LABEL_HEIGHT = 33
const LABEL_GAP = 4
const LETTERS_TOP = 6
const LETTERS_HEIGHT = 16
// Two labels on one row need this much air between them.
const LABELS_APART = 10
const TOP = LABEL_HEIGHT + LABEL_GAP + MARK_OUT
const SWEEP_MS = 1600
const SWEEP_AFTER_MS = 550
const END_AFTER_MS = 2100

const sweepFrames = { from: { width: 0 }, to: { width: '100%' as const } }
const showFrames = { from: { opacity: 0 }, to: { opacity: 1 } }
const popFrames = { from: { opacity: 0, transform: [{ scaleY: 0 }] }, to: { opacity: 1, transform: [{ scaleY: 1 }] } }
const pulseFrames = { from: { opacity: 1 }, to: { opacity: 0.25 } }

// A day of the year (0 is 1 January) as its month and its day in that month, counted from 0.
function dayOf(index: number) {
  let month = 0
  let day = Math.max(0, Math.min(364, index))
  while (day >= MONTH_DAYS[month]) day -= MONTH_DAYS[month++]
  return { month, day }
}

// Where a day stands on the row of blocks: its left edge, or with `end` its right edge.
function placeOf(index: number, end = false) {
  const { month, day } = dayOf(index)
  return month * (BLOCK + GAP) + ((day + (end ? 1 : 0)) / MONTH_DAYS[month]) * BLOCK
}

const dateOf = (index: number) => {
  const { month, day } = dayOf(index)
  return `${MONTHS[month]} ${day + 1}`
}

// The twelve months as blocks. The gold covers exactly the days of the hold: it sweeps once from
// the day of the buy to the last day. A gold tick marks the buy, a second mark the end: milk and
// softly pulsing for a token that is still held, gold for one that was sold.
// The trades of the year are all the recap has, so a buy before 2026 is never seen: the gold
// never starts "before the year" here.
function MonthChart({ hold, width }: { hold: HoldData; width: number }) {
  const still = useStill()
  const unit = width / CONTENT_WIDTH
  // The widths of the two labels as drawn. Until both are known the labels are not shown.
  const [sizes, setSizes] = useState<{ bought?: number; end?: number }>({})
  // The first and the last day. A story from before the server sent them has only the months.
  const from = hold.from ?? MONTH_DAYS.slice(0, hold.month).reduce((sum, days) => sum + days, 0)
  const to = Math.max(from, hold.to ?? MONTH_DAYS.slice(0, hold.endMonth + 1).reduce((sum, days) => sum + days, 0) - 1)
  const start = placeOf(from) * unit
  const end = placeOf(to, true) * unit
  const first = dayOf(from).month
  const last = dayOf(to).month
  const today = new Date()
  const thisMonth = today.getFullYear() === RECAP_YEAR ? today.getMonth() : -1

  const boughtWidth = sizes.bought ?? 0
  const endWidth = sizes.end ?? 0
  const measured = sizes.bought !== undefined && sizes.end !== undefined
  // A label is left aligned at its mark, or right aligned at it when it would stick out on the right.
  const beside = (mark: number, size: number) => (mark + size > width ? Math.max(0, mark - size) : mark)
  const boughtLeft = beside(start, boughtWidth)
  // Both labels above the blocks: the end label is right aligned at its mark. A short hold has no
  // room for that: the end label then goes under the month letters and its mark points down.
  const endAbove = Math.max(0, end - endWidth)
  const below = endAbove < boughtLeft + boughtWidth + LABELS_APART
  const endLeft = below ? beside(end - END_MARK, endWidth) : endAbove
  const lettersTop = TOP + BLOCK_HEIGHT + LETTERS_TOP
  const height = lettersTop + LETTERS_HEIGHT + (below ? LABEL_GAP + LABEL_HEIGHT : 0)
  const endWords = hold.held ? ['Still held', 'today'] : ['Sold', dateOf(to)]
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`The twelve months of 2026. Gold from ${dateOf(from)}, the day you bought $${hold.symbol}, to ${hold.held ? 'today: you still hold it' : `${dateOf(to)}, the day you sold it`}.`}
      style={{ width, height }}
    >
      {/* A soft gold light behind the held months. */}
      <Animated.View
        pointerEvents="none"
        style={[styles.glow, { left: start, width: Math.max(1, end - start), top: TOP }, !still && { animationName: showFrames, animationDuration: `${SWEEP_MS}ms`, animationDelay: `${SWEEP_AFTER_MS}ms`, animationTimingFunction: 'ease-in-out', animationFillMode: 'both' }]}
      />
      {/* The empty months. */}
      {LETTERS.map((_, month) => (
        <View key={month} style={[styles.block, { left: month * (BLOCK + GAP) * unit, width: BLOCK * unit, top: TOP }]} />
      ))}
      {/* The gold: the same twelve blocks, seen only between the first and the last day. */}
      <View style={{ position: 'absolute', left: start, top: TOP, width: Math.max(0, end - start), height: BLOCK_HEIGHT }}>
        <Animated.View
          style={[
            { height: BLOCK_HEIGHT, overflow: 'hidden' },
            still ? { width: '100%' } : { animationName: sweepFrames, animationDuration: `${SWEEP_MS}ms`, animationDelay: `${SWEEP_AFTER_MS}ms`, animationTimingFunction: 'ease-in-out', animationFillMode: 'both' },
          ]}
        >
          <Svg width={width} height={BLOCK_HEIGHT} viewBox={`0 0 ${CONTENT_WIDTH} ${BLOCK_HEIGHT}`} preserveAspectRatio="none" style={{ marginLeft: -start }}>
            <Defs>
              <LinearGradient id="holdGold" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#FFD87A" />
                <Stop offset="1" stopColor={colors.gold} />
              </LinearGradient>
            </Defs>
            {LETTERS.map((_, month) => (
              <Rect key={month} x={month * (BLOCK + GAP)} y={0} width={BLOCK} height={BLOCK_HEIGHT} rx={RADIUS / unit} ry={RADIUS} fill="url(#holdGold)" />
            ))}
          </Svg>
        </Animated.View>
      </View>
      {/* The buy: a thin gold tick from above the blocks to their bottom. */}
      <Animated.View
        style={[styles.tick, { left: start, top: TOP - MARK_OUT, height: BLOCK_HEIGHT + MARK_OUT }, !still && { animationName: showFrames, animationDuration: '300ms', animationDelay: '400ms', animationTimingFunction: 'ease-out', animationFillMode: 'both' }]}
      />
      {/* The end: it pops in when the gold has arrived. */}
      <Animated.View
        style={[
          { position: 'absolute', left: end - END_MARK, top: below ? TOP : TOP - MARK_OUT, width: END_MARK, height: BLOCK_HEIGHT + MARK_OUT, transformOrigin: below ? 'center top' : 'center bottom' },
          !still && { animationName: popFrames, animationDuration: '300ms', animationDelay: `${END_AFTER_MS}ms`, animationTimingFunction: 'ease-out', animationFillMode: 'both' },
        ]}
      >
        <Animated.View
          style={[
            styles.endMark,
            hold.held ? styles.endHeld : { backgroundColor: colors.gold },
            !still && hold.held && { animationName: pulseFrames, animationDuration: '1100ms', animationDelay: `${END_AFTER_MS + 300}ms`, animationTimingFunction: 'ease-in-out', animationIterationCount: 'infinite', animationDirection: 'alternate' },
          ]}
        />
      </Animated.View>
      {/* The month letters. */}
      {LETTERS.map((letter, month) => (
        <Text
          key={month}
          style={[
            styles.letter,
            { left: month * (BLOCK + GAP) * unit, width: BLOCK * unit, top: lettersTop, color: month >= first && month <= last ? colors.muted : colors.quiet },
            month === thisMonth && { fontFamily: fonts.bold, color: colors.milk },
          ]}
        >
          {letter}
        </Text>
      ))}
      {/* The two labels. They are measured first, then set at their marks. */}
      <Animated.View
        onLayout={(event) => {
          const size = Math.ceil(event.nativeEvent.layout.width)
          setSizes((known) => (known.bought === size ? known : { ...known, bought: size }))
        }}
        style={[styles.words, { left: boughtLeft, top: 0, opacity: measured ? 1 : 0 }, !still && measured && { animationName: showFrames, animationDuration: '400ms', animationDelay: '400ms', animationTimingFunction: 'ease-out', animationFillMode: 'both' }]}
      >
        <Text style={styles.caps}>Bought</Text>
        <Text style={[styles.value, { color: colors.gold }]}>{dateOf(from)}</Text>
      </Animated.View>
      <Animated.View
        onLayout={(event) => {
          const size = Math.ceil(event.nativeEvent.layout.width)
          setSizes((known) => (known.end === size ? known : { ...known, end: size }))
        }}
        style={[
          styles.words,
          { left: endLeft, top: below ? lettersTop + LETTERS_HEIGHT + LABEL_GAP : 0, opacity: measured ? 1 : 0 },
          !still && measured && { animationName: showFrames, animationDuration: '400ms', animationDelay: `${END_AFTER_MS}ms`, animationTimingFunction: 'ease-out', animationFillMode: 'both' },
        ]}
      >
        <Text style={styles.caps}>{endWords[0]}</Text>
        <Text style={[styles.value, { color: colors.milk }]}>{endWords[1]}</Text>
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
      <View style={{ marginTop: 'auto' }}>
        <MonthChart hold={hold} width={width} />
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  month: { fontFamily: fonts.black, letterSpacing: -2, color: colors.ink, includeFontPadding: false, marginTop: 2 },
  glow: { position: 'absolute', height: BLOCK_HEIGHT, borderRadius: RADIUS, boxShadow: '0 10px 30px rgba(255,200,87,0.22)' },
  block: { position: 'absolute', height: BLOCK_HEIGHT, borderRadius: RADIUS, backgroundColor: 'rgba(255,248,231,0.07)' },
  tick: { position: 'absolute', width: TICK, backgroundColor: colors.gold },
  endMark: { flex: 1, borderRadius: END_MARK / 2 },
  endHeld: { backgroundColor: colors.milk, boxShadow: '0 0 8px rgba(255,248,231,0.6)' },
  letter: { position: 'absolute', height: LETTERS_HEIGHT, textAlign: 'center', fontFamily: fonts.regular, fontSize: 12, lineHeight: LETTERS_HEIGHT, includeFontPadding: false },
  words: { position: 'absolute', height: LABEL_HEIGHT },
  caps: { fontFamily: fonts.bold, fontSize: 10, lineHeight: 13, letterSpacing: 1, textTransform: 'uppercase', color: colors.muted, includeFontPadding: false },
  value: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, includeFontPadding: false },
})
