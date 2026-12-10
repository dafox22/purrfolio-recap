import { StyleSheet, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useStill } from '@/components/recap/snapshot'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { useScale } from '@/components/recap/screen'
import { BigText, SerifLine, WarmLine } from '@/components/recap/story-bits'
import { TokenLogo } from '@/components/recap/token-logo'
import { colors, DESIGN_WIDTH, easeOut, fonts } from '@/constants/theme'
import type { Story } from '@/utils/api'

// Story screen 5 (board F02_Age): the average launch year of the traded tokens, with the oldest
// token on a silver card and the youngest on a shiny gold one.

type AgeData = NonNullable<Story['age']>

const CONTENT_WIDTH = DESIGN_WIDTH - 48
const RECAP_YEAR = 2026
const FRAME = 'rgba(22,19,29,0.28)'
const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']

function warmLine(year: number): string {
  if (year >= 2025) return 'You like new things.'
  if (year === 2024) return "You're right in the middle."
  if (year === 2023) return 'You trust the classics.'
  return "You're a real OG."
}

function ageWords(year: number): string {
  const years = RECAP_YEAR - year
  if (years <= 0) return 'brand new'
  return years === 1 ? '1 year' : `${years} years`
}

// The years between the two launches, the number written as a word.
function apartWords(years: number): string {
  if (years <= 0) return 'born the same year'
  const word = NUMBERS[years] ?? String(years)
  return years === 1 ? 'one year apart' : `${word} years apart`
}

const popFrames = { from: { opacity: 0, transform: [{ scale: 0.8 }, { translateY: 24 }] }, to: { opacity: 1, transform: [{ scale: 1 }, { translateY: 0 }] } }
// A band of light crosses the gold card, then waits.
const shineFrames = { '0%': { transform: [{ translateX: -160 }, { rotate: '18deg' }] }, '35%': { transform: [{ translateX: 260 }, { rotate: '18deg' }] }, '100%': { transform: [{ translateX: 260 }, { rotate: '18deg' }] } }

function TokenCard({ label, token, gold, tilt, delay, scale }: { label: string; token: AgeData['oldest']; gold: boolean; tilt: string; delay: number; scale: number }) {
  const still = useStill()
  const paper = gold ? colors.gold : colors.silver
  return (
    <View style={{ flex: 1, transform: [{ rotate: tilt }] }}>
      <Animated.View style={!still && { animationName: popFrames, animationDuration: '600ms', animationDelay: `${delay}ms`, animationTimingFunction: easeOut, animationFillMode: 'both' }}>
        <View style={[styles.card, { height: 240 * scale, backgroundColor: paper, boxShadow: gold ? '0 18px 36px rgba(0,0,0,0.4), 0 0 34px rgba(255,200,87,0.35)' : '0 18px 36px rgba(0,0,0,0.4)' }]}>
          <View style={styles.frame}>
            <View style={styles.top}>
              <Text style={styles.cardLabel}>{label}</Text>
              <Text style={styles.cardYear}>{token.year}</Text>
            </View>
            <View style={styles.middle}>
              <View style={[styles.ring, { width: 114, height: 114, borderRadius: 57, opacity: 0.6 }]} />
              <View style={[styles.ring, { width: 86, height: 86, borderRadius: 43 }]} />
              <TokenLogo symbol={token.symbol} image={token.image} size={58} backgroundColor={colors.ink} letterStyle={[styles.coinLetter, { color: paper }]} />
            </View>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={styles.name}>
              ${token.symbol}
            </Text>
            <View style={styles.ageRow}>
              <Text style={styles.ageLabel}>Age</Text>
              <Text style={styles.ageValue}>{ageWords(token.year)}</Text>
            </View>
            {gold && !still ? (
              <Animated.View pointerEvents="none" style={[styles.shine, { animationName: shineFrames, animationDuration: '4200ms', animationDelay: '1600ms', animationTimingFunction: 'ease-in-out', animationIterationCount: 'infinite', animationFillMode: 'both' }]} />
            ) : null}
          </View>
        </View>
      </Animated.View>
    </View>
  )
}

export function Age({ age }: { age: AgeData }) {
  const scale = useScale()
  const width = CONTENT_WIDTH * scale
  const apart = apartWords(age.youngest.year - age.oldest.year)
  return (
    <>
      <Voice text="your crypto taste is from" size={31} delay={100} style={{ marginTop: 34 }} />
      <View style={{ height: 118 * scale, marginTop: 14 }}>
        <Rise delay={250} style={{ marginLeft: -6 }}>
          <BigText text={String(age.year)} size={146 * scale} width={width + 6} />
        </Rise>
      </View>
      <SerifLine text="on average" size={38 * scale} delay={550} style={{ marginTop: 22 }} />
      <WarmLine text={warmLine(age.year)} />
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Two trading cards. The oldest token you traded, on a silver card: $${age.oldest.symbol}, launched ${age.oldest.year}, ${ageWords(age.oldest.year)}. The youngest, on a shiny gold card: $${age.youngest.symbol}, launched ${age.youngest.year}, ${ageWords(age.youngest.year)}. ${apart}.`}
        style={{ marginTop: 'auto' }}
      >
        <View style={styles.cards}>
          <TokenCard label="Oldest" token={age.oldest} gold={false} tilt="-4deg" delay={500} scale={scale} />
          <TokenCard label="Youngest" token={age.youngest} gold tilt="4deg" delay={750} scale={scale} />
        </View>
        <Fade delay={1300} style={styles.apart}>
          <View style={styles.rule} />
          {/* A hard space on both sides gives the line a little room. Without it Android can find the
              box a part of a pixel too narrow, drop the last word to a second line and hide it. */}
          <Text style={styles.apartText}>{`\u00A0${apart}\u00A0`}</Text>
          <View style={styles.rule} />
        </Fade>
      </View>
      <View style={{ height: 16 }} />
    </>
  )
}

const styles = StyleSheet.create({
  cards: { flexDirection: 'row', gap: 14, alignItems: 'flex-end', paddingHorizontal: 4 },
  card: { borderRadius: 16, padding: 7 },
  frame: { flex: 1, borderRadius: 11, borderWidth: 1.5, borderColor: FRAME, paddingVertical: 11, paddingHorizontal: 12, overflow: 'hidden' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardLabel: { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: colors.ink },
  cardYear: { fontFamily: fonts.bold, fontSize: 11, color: colors.ink },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', borderWidth: 1, borderColor: FRAME },
  coinLetter: { fontFamily: fonts.black, fontSize: 26, includeFontPadding: false },
  name: { fontFamily: fonts.black, fontSize: 28, lineHeight: 32, letterSpacing: -1.1, color: colors.ink, includeFontPadding: false },
  ageRow: { marginTop: 6, paddingTop: 7, borderTopWidth: 1, borderTopColor: FRAME, flexDirection: 'row', justifyContent: 'space-between' },
  ageLabel: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink, opacity: 0.75 },
  ageValue: { fontFamily: fonts.bold, fontSize: 12, color: colors.ink },
  // It rests off the card, to the left: while it waits for its first pass it must not lie on the card.
  shine: { position: 'absolute', top: -60, left: 0, width: 46, height: 400, backgroundColor: 'rgba(255,255,255,0.34)', transform: [{ translateX: -160 }, { rotate: '18deg' }] },
  apart: { marginTop: 22, flexDirection: 'row', alignItems: 'center', gap: 6 },
  rule: { flex: 1, height: 1, backgroundColor: 'rgba(255,248,231,0.3)' },
  apartText: { fontFamily: fonts.serif, fontSize: 22, lineHeight: 26, color: colors.gold },
})
