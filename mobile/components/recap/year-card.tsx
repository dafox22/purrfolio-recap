import { DeviceMotion } from 'expo-sensors'
import { ComponentRef, useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { DNA_COLORS, DNA_WORDS } from '@/components/recap/dna'
import { MOODS, topMood } from '@/components/recap/mood-gauge'
import { Fade, Voice } from '@/components/recap/motion'
import { useScale } from '@/components/recap/screen'
import { SoftLight } from '@/components/recap/story-bits'
import { colors, easeOut, fonts } from '@/constants/theme'
import type { Story } from '@/utils/api'

// Story screen 9, part 2 (boards F02_TypeA and V02_Type_*, build notes sections 7 and 15): the
// year card with the type of the wallets as its title. The card tilts with the phone and toward
// the finger that holds it.

type CardData = NonNullable<Story['card']>

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const SEASONS = ['winter', 'spring', 'summer', 'autumn']
const MAX_TILT = 14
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
export function whyLine(card: CardData, hold?: Story['hold']): string {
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
      return (why.eras ?? []).map((era) => `${DNA_WORDS[era.group].era} in ${SEASONS[era.quarter]}`).join(', ')
    case 'night':
      return 'most of your trades happened after 10 PM'
    case 'zoomies':
      return 'half of your holds lasted less than 2 days'
    default:
      return 'a calm year, loaves know how to wait'
  }
}

// The six stats. A stat without data is left out.
export function cardStats(story: Story): { label: string; value: string; gold?: boolean }[] {
  const card = story.card
  if (!card) return []
  const stats: { label: string; value: string; gold?: boolean }[] = []
  if (story.activity) stats.push({ label: 'Trades', value: number(story.activity.trades) })
  stats.push({ label: 'Tokens traded', value: number(card.tokens) })
  if (card.mostTraded) stats.push({ label: 'Most traded', value: `$${card.mostTraded}`, gold: true })
  // The mood of the most active days, the same as on screen 2. Without that screen: the hold.
  if (story.activity?.moodDays) {
    const word = MOODS[topMood(story.activity.moodDays)].word
    stats.push({ label: 'Most active on', value: `${word.slice(0, 1)}${word.slice(1).toLowerCase()} days` })
  } else if (story.hold) stats.push({ label: 'Longest hold', value: `${story.hold.days} ${story.hold.days === 1 ? 'day' : 'days'}` })
  else if (story.activity) stats.push({ label: 'Active days', value: number(story.activity.activeDays) })
  if (story.first) stats.push({ label: 'First trade', value: `${MONTHS_SHORT[story.first.month]} ${story.first.day}` })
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
        {cardStats(story).map((stat) => (
          <View key={stat.label} style={styles.stat}>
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

const toDegrees = (radians: number) => (radians * 180) / Math.PI
// Degrees of card per degree of phone, up and down and left and right.
const GAIN_X = 0.45
const GAIN_Y = 0.55
// The angle between two readings, also across the point where the sensor jumps from 180 to -180.
const turned = (degrees: number) => ((((degrees + 180) % 360) + 360) % 360) - 180
const within = (value: number, reach: number) => Math.max(-reach, Math.min(reach, value))
// Each reading takes this share of the lean away, so a phone held still at a new angle has a
// flat card again after about 4 s.
const SETTLE = 0.0125
const popFrames = { from: { opacity: 0, transform: [{ scale: 0.6 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } }
// The slow sway when no sensor moves the card.
const idleFrames = {
  '0%': { transform: [{ perspective: 900 }, { rotateX: '0deg' }, { rotateY: '0deg' }] },
  '25%': { transform: [{ perspective: 900 }, { rotateX: '4deg' }, { rotateY: '-6deg' }] },
  '50%': { transform: [{ perspective: 900 }, { rotateX: '-1deg' }, { rotateY: '2deg' }] },
  '75%': { transform: [{ perspective: 900 }, { rotateX: '-3deg' }, { rotateY: '6deg' }] },
  '100%': { transform: [{ perspective: 900 }, { rotateX: '0deg' }, { rotateY: '0deg' }] },
}

export function YearCard({ story }: { story: Story }) {
  const scale = useScale()
  const still = useReducedMotion()
  const rx = useSharedValue(0)
  const ry = useSharedValue(0)
  const live = useSharedValue(0)
  const held = useSharedValue(false)

  // True with a motion sensor, false without one. Not known yet: null.
  const [sensor, setSensor] = useState<boolean | null>(null)

  // The card follows the phone: about half a degree of card per degree of phone, from the angle
  // the phone had when the card appeared. The angle it counts from moves along in two cases, so
  // the card is never stuck at its stop: when the phone turns further than the card can show,
  // and slowly while the phone is held still.
  useEffect(() => {
    if (still) return
    let base: { beta: number; gamma: number } | null = null
    let subscription: { remove: () => void } | null = null
    let gone = false
    DeviceMotion.isAvailableAsync()
      .then((available) => {
        if (gone) return
        setSensor(available)
        if (!available) return
        DeviceMotion.setUpdateInterval(50)
        subscription = DeviceMotion.addListener((motion) => {
          const rotation = motion.rotation
          if (!rotation) return
          const beta = toDegrees(rotation.beta)
          const gamma = toDegrees(rotation.gamma)
          if (!base) base = { beta, gamma }
          const up = within(turned(beta - base.beta), MAX_TILT / GAIN_X) * (1 - SETTLE)
          const side = within(turned(gamma - base.gamma), MAX_TILT / GAIN_Y) * (1 - SETTLE)
          base = { beta: beta - up, gamma: gamma - side }
          // The finger goes first. The angle above is still kept, so the card does not jump on release.
          if (held.get()) return
          live.set(1)
          rx.set(withTiming(-up * GAIN_X, { duration: 120 }))
          ry.set(withTiming(side * GAIN_Y, { duration: 120 }))
        })
      })
      .catch(() => setSensor(false))
    return () => {
      gone = true
      subscription?.remove()
    }
  }, [held, live, rx, ry, still])

  const tilt = useAnimatedStyle(() => ({ transform: [{ perspective: 900 }, { rotateX: `${rx.value}deg` }, { rotateY: `${ry.value}deg` }] }))
  // A soft light moves over the card with the tilt.
  const light = useAnimatedStyle(() => ({ opacity: 0.1 + live.value * 0.08, transform: [{ translateX: ry.value * 9 }, { translateY: -rx.value * 9 }] }))

  // The finger: the card tilts toward the touch point and springs back on release.
  // The touch point is taken on the screen and set against the place of the card on the screen.
  // The point a touch reports inside a view counts from whatever lies under the finger (a word,
  // a number), so it jumps while the finger moves over the card.
  const box = useRef<ComponentRef<typeof View>>(null)
  const place = useRef({ x: 0, y: 0, width: 1, height: 1 })
  const measure = () => {
    box.current?.measureInWindow((x, y, width, height) => {
      if (width > 0 && height > 0) place.current = { x, y, width, height }
    })
  }
  const lean = (pageX: number, pageY: number) => {
    const { x, y, width, height } = place.current
    const across = within((pageX - x) / width - 0.5, 0.5)
    const down = within((pageY - y) / height - 0.5, 0.5)
    rx.set(withTiming(-down * 18, { duration: 80 }))
    ry.set(withTiming(across * 22, { duration: 80 }))
  }
  const release = () => {
    held.set(false)
    rx.set(withSpring(0))
    ry.set(withSpring(0))
  }

  if (!story.card) return null
  return (
    <>
      <Voice text="my 2026 on Solana" size={36} delay={100} style={{ marginTop: 34 }} />
      {/* A plain box around the card: it does not move, so its place on the screen can be measured. */}
      <View ref={box} collapsable={false} onLayout={measure} style={{ marginTop: 18 }}>
        <Animated.View style={!still && { animationName: popFrames, animationDuration: '550ms', animationTimingFunction: easeOut, animationFillMode: 'both' }}>
          {/* Only without a sensor the card sways slowly by itself. With one, the sway would hide what the phone does. */}
          <Animated.View style={!still && sensor === false && { animationName: idleFrames, animationDuration: '7000ms', animationDelay: '1200ms', animationTimingFunction: 'ease-in-out', animationIterationCount: 'infinite' }}>
            <Animated.View
              style={tilt}
              // A drag on the card tilts it and is not a swipe to the next screen.
              onStartShouldSetResponder={() => true}
              onResponderTerminationRequest={() => false}
              onResponderGrant={(event) => {
                held.set(true)
                // Measured again: the part may still have been coming in when it was laid out.
                measure()
                lean(event.nativeEvent.pageX, event.nativeEvent.pageY)
              }}
              onResponderMove={(event) => lean(event.nativeEvent.pageX, event.nativeEvent.pageY)}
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
        </Animated.View>
      </View>
      <Fade delay={900} style={{ marginTop: 20, marginHorizontal: 12 }}>
        <Text style={styles.why}>{whyLine(story.card, story.hold)}</Text>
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
