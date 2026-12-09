import { useEffect, useState } from 'react'
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'
import { Fade } from '@/components/recap/motion'
import { colors, fonts } from '@/constants/theme'

// Small pieces the story screens share.

const ROOMY = 1.3
const LEADING = 0.8

// Counts from 0 up to the target, fast at first and slowing down (1.1 s on the boards).
export function useCountUp(target: number, ms = 1100) {
  const still = useReducedMotion()
  const [shown, setShown] = useState(still ? target : 0)
  useEffect(() => {
    if (still) return
    let frame = 0
    const started = Date.now()
    const tick = () => {
      const share = Math.min(1, (Date.now() - started) / ms)
      setShown(Math.round(target * (1 - Math.pow(1 - share, 3))))
      if (share < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [ms, still, target])
  return still ? target : shown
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
  const [fit, setFit] = useState<number | null>(null)
  const shown = fit ?? size
  const font = { fontFamily: fonts.black, includeFontPadding: false, color }
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={label ?? `${text}${tail ?? ''}`}>
      {/* Measured once at full size on a row that never wraps. */}
      <Text
        style={[font, styles.measure, { fontSize: size, letterSpacing: size * -0.06, lineHeight: size * ROOMY }]}
        onTextLayout={(event) => {
          const measured = event.nativeEvent.lines[0]?.width
          if (measured) setFit(Math.floor(size * Math.min(1, width / measured)))
        }}
      >
        {fitText ?? text}
        {tail ? <Text style={{ fontSize: size * tailRatio, letterSpacing: size * tailRatio * -0.06 }}>{tail}</Text> : null}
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
            lineHeight: shown * ROOMY,
            marginVertical: (shown * (LEADING - ROOMY)) / 2,
            opacity: fit === null ? 0 : 1,
          },
        ]}
      >
        {text}
        {tail ? <Text style={{ fontSize: shown * tailRatio, letterSpacing: shown * tailRatio * -0.06 }}>{tail}</Text> : null}
      </Text>
    </View>
  )
}

// The milk serif words next to the giant number, like "days" or "of your active days".
export function SerifLine({ text, size, delay = 500, style }: { text: string; size: number; delay?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Fade delay={delay} style={style}>
      <Text style={{ fontFamily: fonts.serif, fontSize: size, lineHeight: size * 1.05, color: colors.milk }}>{text}</Text>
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
})
