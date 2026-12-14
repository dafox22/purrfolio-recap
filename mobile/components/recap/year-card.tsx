import { useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { useAnimatedStyle, useDerivedValue, useFrameCallback, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated'
import { DNA_COLORS, DNA_WORDS, erasLine, MONTH_NAMES } from '@/components/recap/dna'
import { MOODS, topMood } from '@/components/recap/mood-gauge'
import { Fade, Voice } from '@/components/recap/motion'
import { useScale } from '@/components/recap/screen'
import { SoftLight } from '@/components/recap/story-bits'
import { colors, easeOut, fonts } from '@/constants/theme'
import { loafLine } from '@/features/recap/story-texts'
import type { Story } from '@/utils/api'

// Story screen 9, part 2 (boards F02_TypeA and V02_Type_*, build notes sections 7 and 15): the
// year card with the type of the wallets as its title. The card floats: it turns slowly by
// itself, as if the phone were turned in the hand. A finger stops it and turns it.

type CardData = NonNullable<Story['card']>

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
// The light spot is wider than the card, so its soft edge never shows as a line.
const LIGHT = 460

// The title in lines: the last line is gold.
export const TYPE_LINES: Record<CardData['type'], string[]> = {
  diamond: ['Diamond', 'Paw'],
  scout: ['Scout'],
  survivor: ['Survivor', 'Picker'],
  hopper: ['Narrative', 'Hopper'],
  night: ['Night', 'Shift Cat'],
  zoomies: ['Zoomies'],
  loaf: ['Loaf'],
}

const number = (value: number) => value.toLocaleString('en-US')

// The line under the card: why this type. Small first letter, no full stop.
// `hold` is the longest hold of the story. A card from before the server said whether the token
// is still held takes that from it, when it is the same hold.
// `activeDays`: the active days of the year, for the Loaf line.
export function whyLine(card: CardData, hold?: Story['hold'], dna?: Story['dna'], activeDays?: number): string {
  const why = card.why
  switch (card.type) {
    case 'diamond': {
      // "Never let go" is only true for a token that was not sold.
      const kept = why.held ?? (hold && hold.days === why.days && hold.symbol === why.symbol ? hold.held : false)
      return `you held ${why.symbol ? `$${why.symbol}` : 'one token'} for ${why.days} days${kept ? ' and never let go' : ''}`
    }
    case 'scout':
      return `you found $${why.symbol} at ${number(why.from ?? 0)} holders, now it has ${number(why.to ?? 0)}`
    case 'survivor':
      return `${why.alive} of your ${why.picks} picks still trade`
    case 'hopper':
      // The same months as the DNA screen. Without its bars, the month each quarter starts.
      return (dna ? erasLine(dna) : null) ?? (why.eras ?? []).map((era) => `${DNA_WORDS[era.group].era} from ${MONTH_NAMES[era.quarter * 3]}`).join(', ')
    case 'night':
      return 'most of your trades happened after 10 PM'
    case 'zoomies':
      return 'half of your holds lasted less than 2 days'
    default:
      return loafLine(activeDays)
  }
}

// The six stats: trades, tokens traded, most traded, most active on, longest hold, busiest
// month (Foxy, 10 Dec: it took the place of "First trade"; 14 Dec: "Longest streak" read as days
// in a row, so it says "Longest hold", the number of the longest hold screen). A stat without data is
// left out. Two of them have a stand-in, the first trade of the year:
// - "Most active on" without the mood screen (under 10 active days),
// - "Longest hold" without the longest hold screen (nothing held for a day).
// When both are missing "First trade" stands twice. Foxy: that is fine.
export function cardStats(story: Story): { label: string; value: string; gold?: boolean }[] {
  const card = story.card
  if (!card) return []
  const stats: { label: string; value: string; gold?: boolean }[] = []
  const firstTrade = story.first ? { label: 'First trade', value: `${MONTHS_SHORT[story.first.month]} ${story.first.day}` } : null
  if (story.activity) stats.push({ label: 'Trades', value: number(story.activity.trades) })
  stats.push({ label: 'Tokens traded', value: number(card.tokens) })
  if (card.mostTraded) stats.push({ label: 'Most traded', value: `$${card.mostTraded}`, gold: true })
  // The mood of the most active days, the same as on screen 2.
  if (story.activity?.moodDays) {
    const word = MOODS[topMood(story.activity.moodDays)].word
    stats.push({ label: 'Most active on', value: `${word.slice(0, 1)}${word.slice(1).toLowerCase()} days` })
  } else if (firstTrade) stats.push(firstTrade)
  // The same number of days as the longest hold screen.
  if (story.hold) stats.push({ label: 'Longest hold', value: `${number(story.hold.days)} ${story.hold.days === 1 ? 'day' : 'days'}` })
  else if (firstTrade) stats.push(firstTrade)
  stats.push({ label: 'Busiest month', value: MONTHS[card.busiestMonth] })
  return stats
}

// The card itself, also drawn for the share image.
const PIECE_GAP = 2

export function CardFace({ story, scale }: { story: Story; scale: number }) {
  // How wide every word of the DNA strip is drawn, so no piece gets narrower than its word.
  const [wordWidths, setWordWidths] = useState<Record<string, number>>({})
  const [stripWidth, setStripWidth] = useState(0)
  const card = story.card
  if (!card) return null
  const lines = TYPE_LINES[card.type]
  const dna = story.dna
  const pieces = dna
    ? [
        ...dna.groups.map((share, index) => ({ word: DNA_WORDS[share.group].disc, trades: share.trades, color: DNA_COLORS[index], ink: index === 2 ? colors.milk : colors.ink })),
        ...(dna.other > 0 ? [{ word: 'Other', trades: dna.other, color: 'rgba(255,248,231,0.16)', ink: colors.muted }] : []),
      ]
    : []
  // The pieces of the strip are as wide as their shares of the trades. When every word fits its
  // piece the words stand inside. When one does not, the strip gets thin and the words go under
  // it, each with a dot in the color of its piece. Until the strip and its words are measured the
  // words stand inside.
  const pad = 6 * scale
  const trades = pieces.reduce((sum, piece) => sum + piece.trades, 0)
  const room = stripWidth - PIECE_GAP * (pieces.length - 1)
  const measured = stripWidth > 0 && pieces.every((piece) => wordWidths[piece.word] > 0)
  const wordsInside = !measured || pieces.every((piece) => (piece.trades / trades) * room >= wordWidths[piece.word] + 2 * pad)
  const stripHeight = (wordsInside ? 34 : 14) * scale
  return (
    <View style={[styles.card, { borderRadius: 28 * scale, paddingVertical: 22 * scale, paddingHorizontal: 20 * scale }]}>
      <View accessible accessibilityRole="header" accessibilityLabel={lines.join(' ')}>
        {lines.map((line, index) => (
          <Text
            key={line}
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.title, { fontSize: 52 * scale, lineHeight: 56 * scale, marginVertical: -5.5 * scale, letterSpacing: -2.6 * scale, color: index === lines.length - 1 ? colors.gold : colors.milk }]}
          >
            {line}
          </Text>
        ))}
      </View>
      {dna ? (
        <>
          <Text style={[styles.label, { fontSize: 11 * scale, letterSpacing: 1.1 * scale, color: colors.muted, marginTop: 18 * scale, marginBottom: 8 * scale }]}>2026 DNA</Text>
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={`2026 DNA: mostly ${pieces.map((piece) => piece.word).join(', then ')}`}
            style={[styles.pill, { height: stripHeight, borderRadius: stripHeight / 2 }]}
            onLayout={(event) => setStripWidth(event.nativeEvent.layout.width)}
          >
            {pieces.map((piece) => (
              <View key={piece.word} style={[styles.piece, { flexGrow: piece.trades, backgroundColor: piece.color }]}>
                {wordsInside ? (
                  <Text numberOfLines={1} style={[styles.pieceText, { fontSize: 13 * scale, color: piece.ink }]}>
                    {piece.word}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
          {wordsInside ? null : (
            <View style={[styles.legend, { marginTop: 9 * scale, columnGap: 14 * scale, rowGap: 4 * scale }]}>
              {pieces.map((piece) => (
                <View key={piece.word} style={[styles.legendItem, { gap: 6 * scale }]}>
                  <View style={{ width: 8 * scale, height: 8 * scale, borderRadius: 4 * scale, backgroundColor: piece.word === 'Other' ? 'rgba(255,248,231,0.32)' : piece.color }} />
                  <Text style={[styles.pieceText, { fontSize: 12 * scale, lineHeight: 15 * scale, color: colors.milk }]}>{piece.word}</Text>
                </View>
              ))}
            </View>
          )}
          {/* The words once more, unseen, only to be measured. */}
          <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={styles.measure}>
            {pieces.map((piece) => (
              <Text
                key={piece.word}
                style={[styles.pieceText, { fontSize: 13 * scale }]}
                onLayout={(event) => {
                  const width = Math.ceil(event.nativeEvent.layout.width)
                  setWordWidths((known) => (known[piece.word] === width ? known : { ...known, [piece.word]: width }))
                }}
              >
                {piece.word}
              </Text>
            ))}
          </View>
        </>
      ) : null}
      <View style={[styles.rule, { marginVertical: 18 * scale }]} />
      <View style={[styles.stats, { rowGap: 16 * scale }]}>
        {cardStats(story).map((stat, index) => (
          <View key={`${index} ${stat.label}`} style={styles.stat}>
            <Text style={[styles.label, { fontSize: 11 * scale, letterSpacing: 1.1 * scale, color: colors.quiet, marginBottom: 4 * scale }]}>{stat.label}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.value, { fontSize: 25 * scale, lineHeight: 30 * scale, letterSpacing: -0.9 * scale, color: stat.gold ? colors.gold : colors.milk }]}>
              {stat.value}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
}

const within = (value: number, reach: number) => Math.max(-reach, Math.min(reach, value))
const popFrames = { from: { opacity: 0, transform: [{ scale: 0.6 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } }
// The float (Foxy, 10 Dec; the phone's motion sensor is not used any more): two slow waves of
// different length, so the card never repeats the same turn twice in a row.
const FLOAT_X = 4
const FLOAT_Y = 7
const FLOAT_X_MS = 6200
const FLOAT_Y_MS = 8600
// It starts when the card has popped in, and comes in softly.
const FLOAT_AFTER_MS = 700
const FLOAT_IN_MS = 1400
// The finger: degrees of card per point of drag, and how far the card can be turned.
const TURN_PER_POINT = 0.16
const MAX_TURN = 22

export function YearCard({ story }: { story: Story }) {
  const scale = useScale()
  const still = useReducedMotion()
  // Where the float is in its waves. It stands still while a finger holds the card.
  const clock = useSharedValue(0)
  // How much of the float shows: 0 none, 1 all of it.
  const float = useSharedValue(0)
  // What the finger adds.
  const fx = useSharedValue(0)
  const fy = useSharedValue(0)
  const held = useSharedValue(false)

  useFrameCallback((frame) => {
    if (!held.value) clock.value += frame.timeSincePreviousFrame ?? 0
  }, !still)

  useEffect(() => {
    if (!still) float.set(withDelay(FLOAT_AFTER_MS, withTiming(1, { duration: FLOAT_IN_MS })))
  }, [float, still])

  const rx = useDerivedValue(() => Math.sin((clock.value / FLOAT_X_MS) * 2 * Math.PI) * FLOAT_X * float.value + fx.value)
  const ry = useDerivedValue(() => Math.sin((clock.value / FLOAT_Y_MS) * 2 * Math.PI) * FLOAT_Y * float.value + fy.value)

  const tilt = useAnimatedStyle(() => ({ transform: [{ perspective: 900 }, { rotateX: `${rx.value}deg` }, { rotateY: `${ry.value}deg` }] }))
  // A soft light moves over the card with the tilt.
  const light = useAnimatedStyle(() => ({ opacity: 0.16, transform: [{ translateX: ry.value * 9 }, { translateY: -rx.value * 9 }] }))

  // The finger stops the float where it is and turns the card from there: a drag to the side turns
  // it left and right, a drag up or down tips it. On release the card springs back into the float.
  // The drag is measured on the screen: the point a touch reports inside a view counts from
  // whatever lies under the finger (a word, a number), so it jumps while the finger moves.
  const grab = useRef({ pageX: 0, pageY: 0, rx: 0, ry: 0 })
  const take = (pageX: number, pageY: number) => {
    grab.current = { pageX, pageY, rx: rx.get(), ry: ry.get() }
    held.set(true)
    // The card keeps the angle it had: the finger now carries what the float showed.
    fx.set(grab.current.rx)
    fy.set(grab.current.ry)
    float.set(0)
  }
  const turn = (pageX: number, pageY: number) => {
    const from = grab.current
    fx.set(within(from.rx - (pageY - from.pageY) * TURN_PER_POINT, MAX_TURN))
    fy.set(within(from.ry + (pageX - from.pageX) * TURN_PER_POINT, MAX_TURN))
  }
  const release = () => {
    held.set(false)
    fx.set(withSpring(0))
    fy.set(withSpring(0))
    if (!still) float.set(withTiming(1, { duration: FLOAT_IN_MS }))
  }

  if (!story.card) return null
  return (
    <>
      <Voice text="my 2026 on Solana" size={36} delay={100} style={{ marginTop: 34 }} />
      <View style={{ marginTop: 18 }}>
        <Animated.View style={!still && { animationName: popFrames, animationDuration: '550ms', animationTimingFunction: easeOut, animationFillMode: 'both' }}>
          <Animated.View
            style={tilt}
            // A drag on the card turns it and is not a swipe to the next screen.
            onStartShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={(event) => take(event.nativeEvent.pageX, event.nativeEvent.pageY)}
            onResponderMove={(event) => turn(event.nativeEvent.pageX, event.nativeEvent.pageY)}
            onResponderRelease={release}
            onResponderTerminate={release}
          >
            <CardFace story={story} scale={scale} />
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 28 * scale, overflow: 'hidden' }]}>
              <Animated.View style={[styles.light, light]}>
                <SoftLight
                  id="cardLight"
                  size={LIGHT * scale}
                  stops={[
                    { at: 0, color: colors.milk, opacity: 1 },
                    { at: 0.58, color: colors.milk, opacity: 0 },
                  ]}
                />
              </Animated.View>
            </View>
          </Animated.View>
        </Animated.View>
      </View>
      <Fade delay={900} style={{ marginTop: 20, marginHorizontal: 12 }}>
        <Text style={styles.why}>{whyLine(story.card, story.hold, story.dna, story.activity?.activeDays)}</Text>
      </Fade>
    </>
  )
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#241E30', borderWidth: 1.5, borderColor: 'rgba(255,200,87,0.55)', boxShadow: '0 30px 60px rgba(0,0,0,0.45)' },
  title: { fontFamily: fonts.black, textTransform: 'uppercase', includeFontPadding: false },
  label: { fontFamily: fonts.bold, textTransform: 'uppercase' },
  pill: { flexDirection: 'row', overflow: 'hidden', gap: PIECE_GAP },
  piece: { flexBasis: 0, flexShrink: 0, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  legend: { flexDirection: 'row', flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center' },
  measure: { position: 'absolute', left: 0, top: 0, opacity: 0, flexDirection: 'row', gap: 8 },
  pieceText: { fontFamily: fonts.bold },
  rule: { height: 1, backgroundColor: 'rgba(255,248,231,0.16)' },
  stats: { flexDirection: 'row', flexWrap: 'wrap' },
  stat: { width: '50%', paddingRight: 8 },
  value: { fontFamily: fonts.black, includeFontPadding: false },
  light: { position: 'absolute', left: -60, top: -80 },
  why: { fontFamily: fonts.serif, fontSize: 23, lineHeight: 26.5, textAlign: 'center', color: colors.milk },
})
