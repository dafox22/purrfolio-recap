import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useStill } from '@/components/recap/snapshot'
import { Heatmap } from '@/components/recap/heatmap'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { useScale } from '@/components/recap/screen'
import { BigText, useCountUp } from '@/components/recap/story-bits'
import { TokenLogo } from '@/components/recap/token-logo'
import { colors, DESIGN_WIDTH, easeOut, fonts } from '@/constants/theme'
import type { Story } from '@/utils/api'

// Story screen 3, part 2 (board F02_Top): the most traded token in giant gold with its trades on a
// gold disc, its days of the year, and places 2 to 5 as a list. A tap on a token of the list turns
// it gold and shows its days of the year in place of the winner's; a second tap, or a tap on
// another token, takes that back (Foxy, 10 Dec).

type TopData = NonNullable<Story['top']>

const CONTENT_WIDTH = DESIGN_WIDTH - 48

const popFrames = { from: { opacity: 0, transform: [{ scale: 0.4 }, { rotate: '-20deg' }] }, to: { opacity: 1, transform: [{ scale: 1 }, { rotate: '-6deg' }] } }
const floatFrames = { from: { transform: [{ translateY: 0 }] }, to: { transform: [{ translateY: -8 }] } }
const growFrames = { from: { transform: [{ scaleX: 0 }] }, to: { transform: [{ scaleX: 1 }] } }
const swapFrames = { from: { opacity: 0 }, to: { opacity: 1 } }

function TradesDisc({ trades, size }: { trades: number; size: number }) {
  const still = useStill()
  // The disc pops in at 0.75 s: the count starts with it.
  const shown = useCountUp(trades, 1100, 750)
  return (
    <Animated.View
      accessible
      accessibilityLabel={`${trades} trades`}
      style={!still && { animationName: floatFrames, animationDuration: '4500ms', animationDelay: '1250ms', animationTimingFunction: 'ease-in-out', animationIterationCount: 'infinite', animationDirection: 'alternate' }}
    >
      <Animated.View
        style={[
          styles.disc,
          { width: size, height: size, borderRadius: size / 2 },
          still ? { transform: [{ rotate: '-6deg' }] } : { animationName: popFrames, animationDuration: '500ms', animationDelay: '750ms', animationTimingFunction: easeOut, animationFillMode: 'both' },
        ]}
      >
        <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.discNumber, { fontSize: size * 0.355, lineHeight: size * 0.37, maxWidth: size * 0.84 }]}>
          {shown}
        </Text>
        <Text style={styles.discLabel}>{trades === 1 ? 'trade' : 'trades'}</Text>
      </Animated.View>
    </Animated.View>
  )
}

interface RowProps {
  place: number
  symbol: string
  image?: string | null
  trades: number
  share: number
  delay: number
  last: boolean
  picked: boolean
  // Not there for a token without its days: the row is then not a button.
  onPress?: () => void
}

function Row({ place, symbol, image, trades, share, delay, last, picked, onPress }: RowProps) {
  const still = useStill()
  return (
    <Fade delay={delay}>
      <Pressable
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={`Place ${place}, $${symbol}, ${trades} ${trades === 1 ? 'trade' : 'trades'}`}
        accessibilityHint={onPress ? (picked ? 'Shows the days of your top token again' : 'Shows the days you traded it') : undefined}
        accessibilityState={onPress ? { selected: picked } : undefined}
        disabled={!onPress}
        onPress={onPress}
        style={({ pressed }) => [styles.row, !last && styles.rowLine, pressed && { opacity: 0.7 }]}
      >
        <Text style={[styles.place, picked && { color: colors.gold }]}>{place}</Text>
        <TokenLogo symbol={symbol} image={image} size={32} backgroundColor="#2E2B3A" letterStyle={styles.avatarLetter} />
        <View style={{ flex: 1, marginLeft: 14, marginRight: 52 }}>
          <Text numberOfLines={1} style={[styles.rowSymbol, picked && { color: colors.gold }]}>
            ${symbol}
          </Text>
          {/* A full bar means as many trades as the number one token. */}
          <View style={styles.track}>
            <Animated.View
              style={[
                styles.bar,
                picked && { backgroundColor: colors.gold },
                { width: `${Math.max(2, share * 100)}%`, transformOrigin: 'left' },
                !still && { animationName: growFrames, animationDuration: '600ms', animationDelay: `${delay + 200}ms`, animationTimingFunction: easeOut, animationFillMode: 'both' },
              ]}
            />
          </View>
        </View>
        <View style={styles.count}>
          <Text style={[styles.countNumber, picked && { color: colors.gold }]}>{trades}</Text>
          <Text style={styles.countWord}>{trades === 1 ? 'trade' : 'trades'}</Text>
        </View>
      </Pressable>
    </Fade>
  )
}

export function TopTokens({ top }: { top: TopData }) {
  const scale = useScale()
  const still = useStill()
  const width = CONTENT_WIDTH * scale
  const [winner, ...others] = top.tokens
  // The place in the list of the token whose days are on show. Null: the winner's.
  const [picked, setPicked] = useState<number | null>(null)
  const shown = picked === null ? winner : top.tokens[picked]
  const days = picked === null ? top.days : (shown.days ?? top.days)
  const tokenDays = days.filter((count) => count > 0).length
  return (
    <>
      <Voice text="you kept coming back to" size={31} delay={100} style={{ marginTop: 34 }} />
      {/* The row is as tall as the ticker really is (a long one is drawn smaller), so the disc and
          the warm line always sit right under it. */}
      <View style={{ marginTop: 8, zIndex: 1 }}>
        <Rise delay={250} style={{ marginLeft: -8 }}>
          <BigText text={`$${winner.symbol}`} width={width + 8} size={150 * scale} color={colors.gold} />
        </Rise>
        <View style={{ position: 'absolute', right: -8, top: '100%', marginTop: 22 * scale }}>
          <TradesDisc trades={winner.trades} size={124 * scale} />
        </View>
      </View>
      {/* The block keeps the room the disc needs. */}
      <Fade delay={550} style={{ marginTop: 16 * scale, maxWidth: 196 * scale, minHeight: 136 * scale }}>
        <Text style={styles.loyalty}>What loyalty!</Text>
      </Fade>

      <Fade delay={800} style={{ marginTop: 'auto' }}>
        {/* A new token: its label and its year fade in. Not on the first show, the part does that. */}
        <Animated.View key={picked ?? 'winner'} style={!still && picked !== null && { animationName: swapFrames, animationDuration: '260ms', animationTimingFunction: 'ease-out', animationFillMode: 'both' }}>
          <Text numberOfLines={1} style={[styles.label, { color: colors.gold }]}>
            ${shown.symbol} days
          </Text>
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={`Your 2026 with $${shown.symbol}, one square per day, ${tokenDays} days. The more $${shown.symbol} trades on a day, the brighter its square.`}
            style={{ marginTop: 10 }}
          >
            <Heatmap days={days} width={width} />
          </View>
        </Animated.View>
      </Fade>
      <Fade delay={900} style={{ marginTop: 26 }}>
        <Text style={styles.label}>Others</Text>
      </Fade>
      <View style={{ marginTop: 4 }}>
        {others.map((token, index) => {
          const place = index + 1
          return (
            <Row
              key={token.symbol + index}
              place={place + 1}
              symbol={token.symbol}
              image={token.image}
              trades={token.trades}
              share={token.trades / winner.trades}
              delay={660 + index * 80}
              last={index === others.length - 1}
              picked={picked === place}
              onPress={token.days ? () => setPicked((now) => (now === place ? null : place)) : undefined}
            />
          )
        })}
      </View>
    </>
  )
}

const styles = StyleSheet.create({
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
  discNumber: { fontFamily: fonts.black, letterSpacing: -2.2, color: colors.ink, includeFontPadding: false },
  discLabel: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.1, textTransform: 'uppercase', color: colors.ink, marginTop: 4 },
  loyalty: { fontFamily: fonts.serif, fontSize: 28, lineHeight: 31, color: colors.gold },
  label: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.1, textTransform: 'uppercase', color: colors.muted },
  row: { height: 48, flexDirection: 'row', alignItems: 'center' },
  rowLine: { borderBottomWidth: 1, borderBottomColor: 'rgba(255,248,231,0.13)' },
  place: { width: 30, fontFamily: fonts.regular, fontSize: 13, color: colors.quiet },
  avatarLetter: { fontFamily: fonts.black, fontSize: 13, color: colors.milk },
  rowSymbol: { fontFamily: fonts.black, fontSize: 20, lineHeight: 24, letterSpacing: -0.8, color: colors.milk, includeFontPadding: false },
  track: { marginTop: 3, height: 2, borderRadius: 1, backgroundColor: 'rgba(255,248,231,0.13)' },
  bar: { height: 2, borderRadius: 1, backgroundColor: colors.silver },
  count: { position: 'absolute', right: 0, alignItems: 'flex-end' },
  countNumber: { fontFamily: fonts.black, fontSize: 15, lineHeight: 18, color: colors.milk },
  countWord: { fontFamily: fonts.regular, fontSize: 10, lineHeight: 12, color: colors.quiet },
})
