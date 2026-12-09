import { PropsWithChildren } from 'react'
import { Linking, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg'
import { AppConfig } from '@/constants/app-config'
import { colors, DESIGN_WIDTH, fonts } from '@/constants/theme'

// Board sizes are multiplied by this so the layout fills phones a little wider than 390.
export function useScale() {
  const { width } = useWindowDimensions()
  return width / DESIGN_WIDTH
}

const driftFrames = {
  from: { transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] },
  to: { transform: [{ translateX: -26 }, { translateY: 30 }, { scale: 1.08 }] },
}

// The two soft lights behind every screen: gold top right, silver bottom left. They drift slowly.
function Blobs() {
  const { width, height } = useWindowDimensions()
  const still = useReducedMotion()
  const w = width * 1.4
  const h = height * 1.4
  const gold = { x: w * 0.86, y: h * 0.26, r: 0.3 * Math.hypot(w * 0.86, h * 0.74) }
  const silver = { x: w * 0.08, y: h * 0.84, r: 0.3 * Math.hypot(w * 0.92, h * 0.84) }
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: 'absolute', left: -width * 0.2, top: -height * 0.2, width: w, height: h },
        !still && {
          animationName: driftFrames,
          animationDuration: '12s',
          animationTimingFunction: 'ease-in-out',
          animationIterationCount: 'infinite',
          animationDirection: 'alternate',
        },
      ]}
    >
      <Svg width={w} height={h}>
        <Defs>
          <RadialGradient id="gold" cx={gold.x} cy={gold.y} r={gold.r} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={colors.gold} stopOpacity={0.34} />
            <Stop offset="1" stopColor={colors.gold} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="silver" cx={silver.x} cy={silver.y} r={silver.r} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={colors.silver} stopOpacity={0.2} />
            <Stop offset="1" stopColor={colors.silver} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={gold.x} cy={gold.y} r={gold.r} fill="url(#gold)" />
        <Circle cx={silver.x} cy={silver.y} r={silver.r} fill="url(#silver)" />
      </Svg>
    </Animated.View>
  )
}

// The frame every screen shares: ink ground, the lights, and the header row with its line.
// The story screens pass bar={false}: they carry the progress line instead of the brand bar.
// `year` is the label on the right of the brand bar: 2026, or another year as text, or none.
export function RecapScreen({ children, year = true, bar = true }: PropsWithChildren<{ year?: boolean | string; bar?: boolean }>) {
  const insets = useSafeAreaInsets()
  return (
    <View style={styles.root}>
      <Blobs />
      <View style={[styles.frame, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 28 }]}>
        {bar ? (
          <View style={styles.header}>
            <Text style={styles.label}>Purrfolio Recap</Text>
            {year ? <Text style={styles.label}>{year === true ? '2026' : year}</Text> : null}
          </View>
        ) : null}
        {children}
      </View>
    </View>
  )
}

// The quiet data source line. Same words everywhere, a tap opens Coingecko.
export function Attribution() {
  return (
    <View style={styles.attributionRow}>
      <Pressable
        accessibilityRole="link"
        hitSlop={12}
        onPress={() => Linking.openURL(AppConfig.attribution.url)}
      >
        <Text style={styles.attribution}>{AppConfig.attribution.text}</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ink, overflow: 'hidden' },
  frame: { flex: 1, paddingHorizontal: 24 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  label: { fontFamily: fonts.bold, fontSize: 13, letterSpacing: 1.3, textTransform: 'uppercase', color: colors.milk },
  attributionRow: { minHeight: 46, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
  attribution: { fontFamily: fonts.regular, fontSize: 12, color: colors.quiet },
})
