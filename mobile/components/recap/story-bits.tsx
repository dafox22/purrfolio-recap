import { PropsWithChildren, useEffect, useState } from 'react'
import { StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native'
import Animated from 'react-native-reanimated'
import { inMyVoice, useSnapshot, useStill } from '@/components/recap/snapshot'
import { Fade } from '@/components/recap/motion'
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg'
import { colors, easeOut, fonts } from '@/constants/theme'
import { fitSize, wordsOf } from '@/features/recap/fit-words'

// Small pieces the story screens share.

const ROOMY = 1.3
const LEADING = 0.8

// The giant number of a part starts to rise this long after the part is built (the wait of the
// part, then the wait of the rise).
const NUMBER_SHOWS_MS = 300

// Counts from 0 up to the target, fast at first and slowing down (1.1 s on the boards). It
// starts after `wait`, when its number comes into view: started with the part, most of the
// count ran before anything showed and only its end was seen.
export function useCountUp(target: number, ms = 1100, wait = NUMBER_SHOWS_MS) {
  const still = useStill()
  const [shown, setShown] = useState(still ? target : 0)
  useEffect(() => {
    if (still) return
    let frame = 0
    let started = 0
    const tick = () => {
      const share = Math.min(1, (Date.now() - started) / ms)
      setShown(Math.round(target * (1 - Math.pow(1 - share, 3))))
      if (share < 1) frame = requestAnimationFrame(tick)
    }
    const timer = setTimeout(() => {
      started = Date.now()
      frame = requestAnimationFrame(tick)
    }, wait)
    return () => {
      clearTimeout(timer)
      cancelAnimationFrame(frame)
    }
  }, [ms, still, target, wait])
  return still ? target : shown
}

const DIGITS = '0123456789'.split('')
// How wide a number is at the full size, from the widths of its digits.
function widthOf(text: string, digits: number[]) {
  return text.split('').reduce((sum, letter) => sum + (digits[Number(letter)] ?? 0), 0)
}

interface BigTextProps {
  text: string
  // The widest text this place will show (the end of a count up), so the size is settled once.
  fitText?: string
  // A smaller tail on the same line, like the "%" after a number.
  tail?: string
  tailRatio?: number
  // The font size of the board. A text that would not fit the row gets a smaller one.
  size: number
  width: number
  color?: string
  label?: string
}

// The one giant word or number of a story screen, on one row.
export function BigText({ text, fitText, tail, tailRatio = 0.5, size, width, color = colors.milk, label }: BigTextProps) {
  // The width of the widest text at the full size.
  const [measured, setMeasured] = useState<number | null>(null)
  // The width of each digit at the full size, for a number that counts up.
  const [digits, setDigits] = useState<number[] | null>(null)
  const shown = measured === null ? size : Math.floor(size * Math.min(1, width / measured))
  const font = { fontFamily: fonts.black, includeFontPadding: false, color }
  // The size is settled for the end of the count. A number on the way can be wider than the end
  // (340 is wider than 341): it is pressed together for that moment, so it does not run off the
  // screen and the end keeps its size.
  let squeeze = 1
  if (fitText !== undefined && text !== fitText && measured !== null && digits) {
    const wide = ((measured + widthOf(text, digits) - widthOf(fitText, digits)) * shown) / size
    if (wide > width) squeeze = width / wide
  }
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={label ?? `${text}${tail ?? ''}`}>
      {/* Measured once at full size on a row that never wraps. */}
      <Text
        style={[font, styles.measure, { fontSize: size, letterSpacing: size * -0.06, lineHeight: size * ROOMY }]}
        onTextLayout={(event) => {
          const line = event.nativeEvent.lines[0]?.width
          if (line) setMeasured(line)
        }}
      >
        {fitText ?? text}
        {tail ? <Text style={{ fontSize: size * tailRatio, letterSpacing: size * tailRatio * -0.06 }}>{tail}</Text> : null}
      </Text>
      {fitText !== undefined ? (
        <Text
          style={[font, styles.measure, { fontSize: size, letterSpacing: size * -0.06, lineHeight: size * ROOMY }]}
          onTextLayout={(event) => {
            const lines = event.nativeEvent.lines
            if (lines.length === DIGITS.length) setDigits(lines.map((line) => line.width))
          }}
        >
          {DIGITS.join('\n')}
        </Text>
      ) : null}
      {/* Android cuts glyphs at a tight line box, so the line is roomy and pulled in by margins. */}
      <Text
        numberOfLines={1}
        style={[
          font,
          {
            width: width + size,
            fontSize: shown,
            letterSpacing: shown * -0.06,
            lineHeight: shown * ROOMY,
            marginVertical: (shown * (LEADING - ROOMY)) / 2,
            opacity: measured === null ? 0 : 1,
          },
          squeeze < 1 && { transformOrigin: 'left center', transform: [{ scaleX: squeeze }] },
        ]}
      >
        {text}
        {tail ? <Text style={{ fontSize: shown * tailRatio, letterSpacing: shown * tailRatio * -0.06 }}>{tail}</Text> : null}
      </Text>
    </View>
  )
}

const popFrames = { from: { opacity: 0, transform: [{ scale: 0.4 }, { rotate: '-20deg' }] }, to: { opacity: 1, transform: [{ scale: 1 }, { rotate: '-6deg' }] } }
const floatFrames = { from: { transform: [{ translateY: 0 }] }, to: { transform: [{ translateY: -8 }] } }

// The gold disc of a story screen: tilted, it pops in at 0.75 s and then floats.
export function Disc({ size, label, children }: PropsWithChildren<{ size: number; label: string }>) {
  const still = useStill()
  return (
    <Animated.View
      accessible
      accessibilityLabel={label}
      style={!still && { animationName: floatFrames, animationDuration: '4500ms', animationDelay: '1250ms', animationTimingFunction: 'ease-in-out', animationIterationCount: 'infinite', animationDirection: 'alternate' }}
    >
      <Animated.View
        style={[
          styles.disc,
          { width: size, height: size, borderRadius: size / 2 },
          still ? { transform: [{ rotate: '-6deg' }] } : { animationName: popFrames, animationDuration: '500ms', animationDelay: '750ms', animationTimingFunction: easeOut, animationFillMode: 'both' },
        ]}
      >
        {children}
      </Animated.View>
    </Animated.View>
  )
}

// The small capital words on a disc and over a chart.
export function DiscLabel({ text, style }: { text: string; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.discLabel, style]}>{text}</Text>
}

// A round patch of light that fades out to nothing at its edge. `stops` are the colour and its
// strength from the middle outwards.
export function SoftLight({ size, stops, id }: { size: number; stops: { at: number; color: string; opacity: number }[]; id: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id={id} cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
          {stops.map((stop) => (
            <Stop key={stop.at} offset={stop.at} stopColor={stop.color} stopOpacity={stop.opacity} />
          ))}
        </RadialGradient>
      </Defs>
      <Circle cx={50} cy={50} r={50} fill={`url(#${id})`} />
    </Svg>
  )
}

// The milk serif words next to the giant number, like "days" or "of your active days".
// With fit (the width of the line) a word too wide for it makes the font smaller, so a word
// never breaks in the middle (final check M3 and L6, build 11).
export function SerifLine({ text, size, fit, delay = 500, style }: { text: string; size: number; fit?: number; delay?: number; style?: StyleProp<ViewStyle> }) {
  // On the share image these words go on in the user's own voice, like the gold line above them.
  const snapshot = useSnapshot()
  const shown = snapshot ? inMyVoice(text) : text
  // The width of the widest word at the full size, measured on rows that never wrap.
  const [widest, setWidest] = useState<number | null>(null)
  const fontSize = fit === undefined ? size : fitSize(size, fit, widest)
  const font = { fontFamily: fonts.serif, color: colors.milk }
  return (
    <Fade delay={delay} style={style}>
      {fit !== undefined ? (
        <Text
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={[font, styles.measure, { fontSize: size, lineHeight: size * 1.05 }]}
          onTextLayout={(event) => setWidest(Math.max(0, ...event.nativeEvent.lines.map((line) => line.width)))}
        >
          {wordsOf(shown).join('\n')}
        </Text>
      ) : null}
      <Text style={[font, { fontSize, lineHeight: fontSize * 1.05, opacity: fit !== undefined && widest === null ? 0 : 1 }]}>{shown}</Text>
    </Fade>
  )
}

// The warm line (build notes, "Lines with a condition"): gold serif, it fades in last. No line
// for a case: nothing is drawn.
export function WarmLine({ text, style }: { text: string | null; style?: StyleProp<ViewStyle> }) {
  if (!text) return null
  return (
    <Fade delay={1100} style={[{ marginTop: 12 }, style]}>
      <Text style={styles.warm}>{text}</Text>
    </Fade>
  )
}

const styles = StyleSheet.create({
  measure: { position: 'absolute', left: 0, top: 0, width: 4000, opacity: 0 },
  warm: { fontFamily: fonts.serif, fontSize: 25, lineHeight: 27, color: colors.gold },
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
  discLabel: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.1, textTransform: 'uppercase', color: colors.ink },
})
