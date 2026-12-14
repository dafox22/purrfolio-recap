import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useStill } from '@/components/recap/snapshot'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { useScale } from '@/components/recap/screen'
import { BigText, Disc, DiscLabel, SerifLine, useCountUp, WarmLine } from '@/components/recap/story-bits'
import { TokenLogo } from '@/components/recap/token-logo'
import { colors, DESIGN_WIDTH, easeOut, fonts } from '@/constants/theme'
import type { Story } from '@/utils/api'

// Story screen 8 (board F02_Standing): how many of the tokens bought this year still trade. One
// dot per token. They all start gold, then the dead ones blink twice together and go out.
// A tap on a dot names its token.

type StandingData = NonNullable<Story['standing']>
type Token = NonNullable<StandingData['tokens']>[number]

const CONTENT_WIDTH = DESIGN_WIDTH - 48
// The dots fill in, stay full for a moment, then the dead ones blink and fade (1 s in all).
const BLINK_AT = 2010
const BLINK_MS = 1000
const COUNT_AT = 2700
const COUNT_MS = 450
// Columns to try, from the 12 of the board. More picks get smaller dots.
const GRIDS = [12, 16, 20, 24, 30, 36, 48]
const MAX_HEIGHT = 170
// The most dots that fit: 48 columns of 23. With more picks one dot stands for several tokens.
const MAX_DOTS = 48 * 23
// From this many dots on the gone ones blink as one layer, not each on its own.
const MANY_DOTS = 300

const blinkFrames = {
  '0%': { opacity: 1, transform: [{ scale: 1 }] },
  '14%': { opacity: 0.1 },
  '28%': { opacity: 1 },
  '42%': { opacity: 0.1 },
  '56%': { opacity: 1 },
  '72%': { opacity: 1, transform: [{ scale: 1 }] },
  '100%': { opacity: 0, transform: [{ scale: 0.4 }] },
}
const blinkTogetherFrames = { '0%': { opacity: 1 }, '14%': { opacity: 0.1 }, '28%': { opacity: 1 }, '42%': { opacity: 0.1 }, '56%': { opacity: 1 }, '72%': { opacity: 1 }, '100%': { opacity: 0 } }

function warmLine(share: number): string {
  if (share >= 0.6) return 'You pick survivors.'
  if (share >= 0.4) return 'Half made it.\nThat is still a lot in our world.'
  return 'You like moon shots?'
}

function voiceLine(data: StandingData): string {
  if (data.alive === data.picks) return 'all of your picks made it'
  if (data.alive === 0) return 'none of your picks made it'
  return 'some of your picks made it'
}

// The dot size and the columns that fit this many picks.
function gridFor(picks: number) {
  for (const columns of GRIDS) {
    const dot = columns === 12 ? 20 : CONTENT_WIDTH / (columns * 1.45)
    const step = dot * 1.5
    const rows = Math.ceil(picks / columns)
    if ((rows - 1) * step + dot <= MAX_HEIGHT || columns === GRIDS[GRIDS.length - 1]) return { columns, dot, step, rows }
  }
  return { columns: 12, dot: 20, step: 30, rows: Math.ceil(picks / 12) }
}

// Counts up to the number of gone tokens while their dots fade.
function useLateCount(target: number) {
  const still = useStill()
  const [shown, setShown] = useState(still ? target : 0)
  useEffect(() => {
    if (still) return
    let frame = 0
    const started = Date.now() + COUNT_AT
    const tick = () => {
      const share = Math.min(1, Math.max(0, (Date.now() - started) / COUNT_MS))
      setShown(Math.round(target * share))
      if (share < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [still, target])
  return still ? target : shown
}

const popFrames = { from: { opacity: 0, transform: [{ translateY: 6 }, { scale: 0.96 }] }, to: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] } }
const BUBBLE_WIDTH = 196

// The bubble over the picked dot: does the token still trade, its logo, ticker and name.
function TokenBubble({ token, center, bottom, width }: { token: Token; center: number; bottom: number; width: number }) {
  const still = useStill()
  const left = Math.min(Math.max(center - BUBBLE_WIDTH / 2, 0), width - BUBBLE_WIDTH)
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[styles.bubble, { left, bottom, width: BUBBLE_WIDTH }, !still && { animationName: popFrames, animationDuration: '180ms', animationTimingFunction: easeOut, animationFillMode: 'both' }]}
    >
      <View style={[styles.tip, { left: Math.min(BUBBLE_WIDTH - 22, Math.max(10, center - left - 6)) }]} />
      <Text style={[styles.bubbleState, !token.alive && { color: 'rgba(22,19,29,0.55)' }]}>{token.alive ? 'Still trading' : 'Quiet now'}</Text>
      <View style={styles.bubbleRow}>
        <TokenLogo symbol={token.symbol ?? '?'} image={token.image} size={34} backgroundColor={colors.ink} letterStyle={styles.bubbleLetter} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={styles.bubbleSymbol}>
            {token.symbol ? `$${token.symbol}` : 'Unknown token'}
          </Text>
          <Text numberOfLines={1} style={styles.bubbleName}>
            {token.symbol ? (token.name ?? ' ') : 'Coingecko has no name for it'}
          </Text>
        </View>
      </View>
    </Animated.View>
  )
}

// One dot per pick. A tap on a dot names its token, a tap on it again lets it go.
function Dots({ data, width, picked, onPick }: { data: StandingData; width: number; picked: number | null; onPick: (index: number | null) => void }) {
  const still = useStill()
  const unit = width / CONTENT_WIDTH
  const gone = data.picks - data.alive
  // How many tokens one dot stands for. The numbers on the screen stay the real ones.
  const per = Math.ceil(data.picks / MAX_DOTS)
  const count = Math.ceil(data.picks / per)
  let aliveDots = per === 1 ? data.alive : Math.round(data.alive / per)
  if (per > 1) {
    // Some alive and some gone always show as at least one dot each.
    if (data.alive > 0) aliveDots = Math.max(1, aliveDots)
    if (gone > 0) aliveDots = Math.min(count - 1, aliveDots)
  }
  const many = count > MANY_DOTS
  const grid = gridFor(count)
  const dot = grid.dot * unit
  const shownGone = useLateCount(gone)
  const height = ((grid.rows - 1) * grid.step + grid.dot) * unit
  const border = Math.max(1, dot * 0.1)
  // The room around a dot that still counts as a touch on it.
  const slop = Math.max(0, (grid.step * unit - dot) / 2)
  // A dot names its token only while one dot is one token.
  const tokens = per === 1 && data.tokens && data.tokens.length === data.picks ? data.tokens : null
  const leftOf = (index: number) => (index % grid.columns) * ((width - dot) / (grid.columns - 1))
  const topOf = (index: number) => Math.floor(index / grid.columns) * grid.step * unit
  const token = tokens && picked !== null ? tokens[picked] : null
  return (
    <View accessibilityLabel={`${data.picks} dots for the ${data.picks} tokens you bought in 2026. ${data.alive} still trade today, ${gone} are quiet now.`}>
      <View style={styles.labels}>
        <Text style={[styles.label, { color: colors.gold }]}>Still trading</Text>
        <Text style={[styles.label, { color: colors.quiet }]}>Quiet</Text>
      </View>
      <Fade delay={550} style={{ height, marginTop: 12 }}>
        {Array.from({ length: count }, (_, index) => {
          const place = { position: 'absolute' as const, left: leftOf(index), top: topOf(index), width: dot, height: dot, borderRadius: dot / 2 }
          const mine = picked === index
          // The other dots step back while one is picked.
          const shade = picked !== null && !mine ? { opacity: 0.4 } : null
          const alive = index < aliveDots
          return (
            <Pressable
              key={index}
              disabled={!tokens}
              accessibilityRole="button"
              accessibilityLabel={tokens ? `${tokens[index].symbol ? `$${tokens[index].symbol}` : 'Unknown token'}, ${alive ? 'still trading' : 'gone'}` : undefined}
              hitSlop={slop}
              onPress={() => onPick(mine ? null : index)}
              style={[place, alive ? { backgroundColor: colors.gold } : { borderWidth: border, borderColor: mine ? colors.milk : 'rgba(255,248,231,0.45)' }, shade]}
            >
              {alive || still || many ? null : (
                <Animated.View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: -border,
                    top: -border,
                    width: dot,
                    height: dot,
                    borderRadius: dot / 2,
                    backgroundColor: colors.gold,
                    animationName: blinkFrames,
                    animationDuration: `${BLINK_MS}ms`,
                    animationDelay: `${BLINK_AT}ms`,
                    animationTimingFunction: 'linear',
                    animationFillMode: 'both',
                  }}
                />
              )}
            </Pressable>
          )
        })}
        {many && !still && aliveDots < count ? (
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { animationName: blinkTogetherFrames, animationDuration: `${BLINK_MS}ms`, animationDelay: `${BLINK_AT}ms`, animationTimingFunction: 'linear', animationFillMode: 'both' }]}
          >
            {Array.from({ length: count - aliveDots }, (_, index) => (
              <View key={index} style={{ position: 'absolute', left: leftOf(aliveDots + index), top: topOf(aliveDots + index), width: dot, height: dot, borderRadius: dot / 2, backgroundColor: colors.gold }} />
            ))}
          </Animated.View>
        ) : null}
        {token && picked !== null ? <TokenBubble key={picked} token={token} center={leftOf(picked) + dot / 2} bottom={height - topOf(picked) + 12} width={width} /> : null}
      </Fade>
      <View style={styles.under}>
        {/* A pick is a token bought this year, not every token traded (UI check L7, build 8):
            the card's "Tokens traded" can be higher. */}
        <Text style={[styles.gone, { flex: 1 }]}>{per > 1 ? `One dot is ${per} tokens bought in 2026` : 'Tokens bought in 2026'}</Text>
        <Text style={styles.gone}>{gone > 0 ? shownGone : ' '}</Text>
      </View>
    </View>
  )
}

export function Standing({ standing }: { standing: StandingData }) {
  const scale = useScale()
  const width = CONTENT_WIDTH * scale
  const shown = useCountUp(standing.alive)
  const [picked, setPicked] = useState<number | null>(null)
  // A number of three digits fills the row: the disc then sits under it, beside the words (like
  // on the longest hold), not over its last digit.
  const wide = standing.alive >= 100
  return (
    <>
      <Voice text={voiceLine(standing)} size={31} delay={100} style={{ marginTop: 34 }} />
      <View style={{ height: 196 * scale, marginTop: 8 }}>
        <Rise delay={250} style={{ marginLeft: -8 }}>
          <BigText text={String(shown)} fitText={String(standing.alive)} label={`${standing.alive} of ${standing.picks} picks still trade today`} size={236 * scale} width={width + 8} />
        </Rise>
        <View style={{ position: 'absolute', right: 4, top: (wide ? 170 : 84) * scale }}>
          <Disc size={124 * scale} label={`out of ${standing.picks} picks`}>
            <DiscLabel text="out of" />
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.picks, { fontSize: 46 * scale, lineHeight: 48 * scale, maxWidth: 104 * scale }]}>
              {standing.picks}
            </Text>
            <DiscLabel text="picks" />
          </Disc>
        </View>
      </View>
      <SerifLine text={standing.alive === 1 ? 'still trades today' : 'still trade today'} size={44 * scale} style={{ marginTop: 22, maxWidth: wide ? width - 132 * scale : undefined }} />
      <WarmLine text={warmLine(standing.alive / standing.picks)} />
      {/* A tap anywhere outside the dots lets the picked one go. */}
      {picked !== null ? <Pressable accessible={false} onPress={() => setPicked(null)} style={StyleSheet.absoluteFill} /> : null}
      <View style={{ marginTop: 'auto' }}>
        <Dots data={standing} width={width} picked={picked} onPick={setPicked} />
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  picks: { fontFamily: fonts.black, letterSpacing: -2.3, color: colors.ink, includeFontPadding: false, marginTop: 2 },
  labels: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.1, textTransform: 'uppercase' },
  bubble: { position: 'absolute', paddingHorizontal: 12, paddingTop: 9, paddingBottom: 10, borderRadius: 14, backgroundColor: colors.milk, boxShadow: '0 12px 28px rgba(0,0,0,0.45)' },
  tip: { position: 'absolute', bottom: -5, width: 12, height: 12, borderRadius: 2, backgroundColor: colors.milk, transform: [{ rotate: '45deg' }] },
  bubbleState: { fontFamily: fonts.bold, fontSize: 10, lineHeight: 14, letterSpacing: 0.8, textTransform: 'uppercase', color: '#9A6B00' },
  bubbleRow: { marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 10 },
  bubbleLetter: { fontFamily: fonts.black, fontSize: 14, color: colors.milk },
  bubbleSymbol: { fontFamily: fonts.black, fontSize: 17, lineHeight: 21, letterSpacing: -0.4, color: colors.ink },
  bubbleName: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 15, color: 'rgba(22,19,29,0.6)' },
  under: { marginTop: 8, flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  gone: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.quiet },
})
