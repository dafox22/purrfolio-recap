import { Image } from 'expo-image'
import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { cubicBezier, useReducedMotion } from 'react-native-reanimated'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { useScale } from '@/components/recap/screen'
import { SoftLight } from '@/components/recap/story-bits'
import { colors, fonts } from '@/constants/theme'

// Story screen 9, part 1 (board F02_TypeQ, build notes "The pack on 8a"): a gold gacha pack that
// says "Who you really are." A tap rips it open: the top strip tears off and flies up to the
// right, the pack shakes, drops and fades, a gold flash comes from the middle. Then the card
// shows by itself.

const PACK = require('@/assets/recap/recap-pack.png')
const WIDTH = 252
const HEIGHT = 408
// The tear line, from the top of the pack.
const SEAM = 68
const RIP_MS = 850
const OPENED_AFTER_MS = 950

const ripEase = cubicBezier(0.3, 0.5, 0.3, 1)
const wiggleFrames = {
  '0%': { transform: [{ rotate: '-4deg' }] },
  '84%': { transform: [{ rotate: '-4deg' }] },
  '88%': { transform: [{ rotate: '-8deg' }] },
  '92%': { transform: [{ rotate: '-1deg' }] },
  '96%': { transform: [{ rotate: '-5deg' }] },
  '100%': { transform: [{ rotate: '-4deg' }] },
}
const stripFrames = {
  '0%': { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { rotate: '0deg' }] },
  '28%': { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { rotate: '-12deg' }] },
  '42%': { opacity: 1, transform: [{ translateX: 8 }, { translateY: -16 }, { rotate: '-18deg' }] },
  '100%': { opacity: 0, transform: [{ translateX: 84 }, { translateY: -170 }, { rotate: '40deg' }] },
}
const bodyFrames = {
  '0%': { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] },
  '10%': { transform: [{ translateX: -3 }, { translateY: 0 }, { scale: 1 }] },
  '20%': { transform: [{ translateX: 3 }, { translateY: 0 }, { scale: 1 }] },
  '30%': { transform: [{ translateX: -2 }, { translateY: 0 }, { scale: 1 }] },
  '42%': { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] },
  '100%': { opacity: 0, transform: [{ translateX: 0 }, { translateY: 50 }, { scale: 0.93 }] },
}
const flashFrames = {
  '0%': { opacity: 0, transform: [{ scale: 0.2 }] },
  '45%': { opacity: 0, transform: [{ scale: 0.2 }] },
  '78%': { opacity: 1, transform: [{ scale: 1.2 }] },
  '100%': { opacity: 0.4, transform: [{ scale: 1.9 }] },
}

// The pack picture with its text, drawn at full size. It is shown twice, cut at the tear line.
function PackFace({ unit }: { unit: number }) {
  return (
    <View style={{ width: WIDTH * unit, height: HEIGHT * unit }}>
      <Image source={PACK} style={StyleSheet.absoluteFill} contentFit="fill" />
      <View style={[styles.dashes, { left: 22 * unit, right: 22 * unit, top: SEAM * unit }]} />
      <View style={[styles.labels, { left: 26 * unit, right: 26 * unit, top: 90 * unit }]}>
        <Text style={[styles.label, { fontSize: 10 * unit }]}>Purrfolio Recap</Text>
        <Text style={[styles.label, { fontSize: 10 * unit }]}>2026</Text>
      </View>
      <Text style={[styles.big, { left: 24 * unit, top: 146 * unit, fontSize: 50 * unit, lineHeight: 46 * unit, letterSpacing: -2.5 * unit }]}>{'Who you\nreally\nare.'}</Text>
      <Text style={[styles.label, { position: 'absolute', left: 26 * unit, top: 322 * unit, fontSize: 10 * unit }]}>1 type inside</Text>
    </View>
  )
}

// `rip` is true when the swipe or the round arrow asked for the reveal instead of a tap.
export function Pack({ rip, onOpened }: { rip: boolean; onOpened: () => void }) {
  const unit = useScale()
  const still = useReducedMotion()
  const [tapped, setTapped] = useState(false)
  const ripping = rip || tapped

  useEffect(() => {
    if (!ripping) return
    const timer = setTimeout(onOpened, still ? 0 : OPENED_AFTER_MS)
    return () => clearTimeout(timer)
  }, [onOpened, ripping, still])

  const playing = ripping && !still
  return (
    <>
      <Voice text="we watched your whole year" size={31} delay={100} style={{ marginTop: 34 }} />
      <Rise delay={900} style={{ marginTop: 'auto', alignSelf: 'center' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="A gold pack that says: Who you really are. Tap to open it." disabled={ripping} onPress={() => setTapped(true)}>
          <Animated.View
            style={[
              styles.pack,
              { width: WIDTH * unit, height: HEIGHT * unit },
              !still && !ripping && { animationName: wiggleFrames, animationDuration: '3400ms', animationDelay: '2200ms', animationTimingFunction: 'ease-in-out', animationIterationCount: 'infinite' },
            ]}
          >
            <Animated.View
              pointerEvents="none"
              style={[styles.flash, { left: (WIDTH * unit) / 2 - 160, top: (HEIGHT * unit) / 2 - 160 }, playing && { animationName: flashFrames, animationDuration: '950ms', animationTimingFunction: 'ease-out', animationFillMode: 'both' }]}
            >
              <SoftLight
                id="packFlash"
                size={320}
                stops={[
                  { at: 0, color: colors.milk, opacity: 0.95 },
                  { at: 0.34, color: colors.gold, opacity: 0.55 },
                  { at: 0.7, color: colors.gold, opacity: 0 },
                ]}
              />
            </Animated.View>
            {/* Below the tear line. */}
            <Animated.View style={[{ position: 'absolute', left: 0, top: SEAM * unit, width: WIDTH * unit, height: (HEIGHT - SEAM) * unit, overflow: 'hidden' }, playing && { animationName: bodyFrames, animationDuration: `${RIP_MS}ms`, animationTimingFunction: ripEase, animationFillMode: 'both' }]}>
              <View style={{ marginTop: -SEAM * unit }}>
                <PackFace unit={unit} />
              </View>
            </Animated.View>
            {/* The strip above it, which tears off around its right end. */}
            <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: WIDTH * unit, height: SEAM * unit, overflow: 'hidden', transformOrigin: 'right bottom' }, playing && { animationName: stripFrames, animationDuration: `${RIP_MS}ms`, animationTimingFunction: ripEase, animationFillMode: 'both' }]}>
              <PackFace unit={unit} />
            </Animated.View>
          </Animated.View>
        </Pressable>
      </Rise>
      <Fade delay={1700} style={{ marginTop: 26, marginBottom: 'auto' }}>
        {/* The hint goes as soon as the pack opens: it has nothing to say during the flash. */}
        <Animated.Text style={[styles.hint, { opacity: ripping ? 0 : 1 }, !still && { transitionProperty: 'opacity', transitionDuration: 150 }]}>tap to reveal</Animated.Text>
      </Fade>
    </>
  )
}

const styles = StyleSheet.create({
  pack: { transform: [{ rotate: '-4deg' }], boxShadow: '0 26px 40px rgba(0,0,0,0.35)' },
  flash: { position: 'absolute', width: 320, height: 320, opacity: 0 },
  dashes: { position: 'absolute', borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: colors.ink, opacity: 0.8 },
  labels: { position: 'absolute', flexDirection: 'row', justifyContent: 'space-between' },
  label: { fontFamily: fonts.bold, letterSpacing: 1, textTransform: 'uppercase', color: colors.ink },
  big: { position: 'absolute', fontFamily: fonts.black, color: colors.ink, includeFontPadding: false },
  hint: { fontFamily: fonts.serif, fontSize: 22, lineHeight: 26, textAlign: 'center', color: colors.muted },
})
