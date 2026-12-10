import { useNavigation } from 'expo-router'
import { ComponentRef, createContext, PropsWithChildren, RefObject, useEffect, useRef, useState } from 'react'
import { Linking, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg'
import { AppConfig } from '@/constants/app-config'
import { useSnapshot } from '@/components/recap/snapshot'
import { colors, DESIGN_WIDTH, fonts } from '@/constants/theme'

// A change of screen in two steps: the content of the screen on show leaves (0.2 s), then the
// next screen is opened. The next screen is built while nothing moves, so its building does not
// make the change stutter, and two screens are never drawn over each other.
export const SCREEN_LEAVE_MS = 200
const screenLeaveFrames = { from: { opacity: 1, transform: [{ translateY: 0 }] }, to: { opacity: 0, transform: [{ translateY: -24 }] } }

// `leaving` goes to RecapScreen. `leave(action)` lets the content go and then runs the action.
export function useLeave() {
  const navigation = useNavigation()
  const still = useReducedMotion()
  const [leaving, setLeaving] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // True from the tap until this screen is on show again. The screen stays under the finger for
  // a moment after the next one was asked for: a second tap must not open the next one twice.
  const gone = useRef(false)
  useEffect(() => {
    // Back on this screen: its content shows again.
    const off = navigation.addListener('focus', () => {
      gone.current = false
      setLeaving(false)
    })
    return () => {
      off()
      if (timer.current) clearTimeout(timer.current)
    }
  }, [navigation])
  const leave = (action: () => void) => {
    if (gone.current) return
    gone.current = true
    if (still) return action()
    setLeaving(true)
    timer.current = setTimeout(() => {
      timer.current = null
      action()
    }, SCREEN_LEAVE_MS)
  }
  return { leaving, leave }
}

// The ground of the app as a view that glass can blur (the next arrow of the story). It is set
// in app/_layout.tsx, around the Backdrop.
export const GroundContext = createContext<RefObject<ComponentRef<typeof View> | null> | null>(null)

// Board sizes are multiplied by this so the layout fills phones a little wider than 390.
// A snapshot (the share image) is always drawn on the board itself.
export function useScale() {
  const { width } = useWindowDimensions()
  const snapshot = useSnapshot()
  return snapshot ? 1 : width / DESIGN_WIDTH
}

const driftFrames = {
  from: { transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] },
  to: { transform: [{ translateX: -26 }, { translateY: 30 }, { scale: 1.08 }] },
}

// The lights are soft, so they are drawn at a quarter of their size and stretched: the picture
// behind the screen is 16 times smaller to draw and to keep.
const LIGHTS_SHRINK = 4

// The ground of the whole app: ink, and two soft lights, gold top right and silver bottom left,
// that drift slowly. It is drawn once, behind all screens (see app/_layout.tsx), so a change of
// screen does not draw it anew and the lights do not jump back to where they started.
export function Backdrop() {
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
      <Svg
        width={w / LIGHTS_SHRINK}
        height={h / LIGHTS_SHRINK}
        viewBox={`0 0 ${w} ${h}`}
        style={{ transformOrigin: 'left top', transform: [{ scale: LIGHTS_SHRINK }] }}
      >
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

// The frame every screen shares: the header row with its line. The ink ground and the lights
// are behind it, drawn once for the whole app.
// The story screens pass bar={false}: they carry the progress column instead of the brand bar.
// `year` is the label on the right of the brand bar: 2026, or another year as text, or none.
// `leaving`: the content is on its way out (see useLeave).
export function RecapScreen({ children, year = true, bar = true, leaving = false }: PropsWithChildren<{ year?: boolean | string; bar?: boolean; leaving?: boolean }>) {
  const insets = useSafeAreaInsets()
  const still = useReducedMotion()
  return (
    <View style={styles.root}>
      <Animated.View
        style={[
          styles.frame,
          { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 28 },
          leaving && !still && { animationName: screenLeaveFrames, animationDuration: `${SCREEN_LEAVE_MS}ms`, animationTimingFunction: 'ease-in', animationFillMode: 'both' },
        ]}
      >
        {bar ? (
          <View style={styles.header}>
            <Text style={styles.label}>Purrfolio Recap</Text>
            {year ? <Text style={styles.label}>{year === true ? '2026' : year}</Text> : null}
          </View>
        ) : null}
        {children}
      </Animated.View>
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
  root: { flex: 1, overflow: 'hidden' },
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
