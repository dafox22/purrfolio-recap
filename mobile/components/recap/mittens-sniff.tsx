import { useEffect, useState } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'
import Svg, { Defs, Ellipse, RadialGradient, Rect, Stop } from 'react-native-svg'
import { colors } from '@/constants/theme'

// Mittens sniffing, 16 frames by Foxy (see assets/recap/mittens-sniff/README.md).
// Every frame stays 300 ms, then the loop starts again. With reduced motion: frame 8, sitting.
// `done`: the sniffing is over, Mittens sits and looks at you.

const FRAMES = [
  require('@/assets/recap/mittens-sniff/frame-01.png'),
  require('@/assets/recap/mittens-sniff/frame-02.png'),
  require('@/assets/recap/mittens-sniff/frame-03.png'),
  require('@/assets/recap/mittens-sniff/frame-04.png'),
  require('@/assets/recap/mittens-sniff/frame-05.png'),
  require('@/assets/recap/mittens-sniff/frame-06.png'),
  require('@/assets/recap/mittens-sniff/frame-07.png'),
  require('@/assets/recap/mittens-sniff/frame-08.png'),
  require('@/assets/recap/mittens-sniff/frame-09.png'),
  require('@/assets/recap/mittens-sniff/frame-10.png'),
  require('@/assets/recap/mittens-sniff/frame-11.png'),
  require('@/assets/recap/mittens-sniff/frame-12.png'),
  require('@/assets/recap/mittens-sniff/frame-13.png'),
  require('@/assets/recap/mittens-sniff/frame-14.png'),
  require('@/assets/recap/mittens-sniff/frame-15.png'),
  require('@/assets/recap/mittens-sniff/frame-16.png'),
]
const FRAME_MS = 300
const SITTING = 7

export function MittensSniff({ size = 220, done = false }: { size?: number; done?: boolean }) {
  const still = useReducedMotion()
  const [step, setStep] = useState(0)
  const frame = still || done ? SITTING : step

  useEffect(() => {
    if (still || done) return
    const timer = setInterval(() => setStep((current) => (current + 1) % FRAMES.length), FRAME_MS)
    return () => clearInterval(timer)
  }, [still, done])

  return (
    <View accessible focusable={false} accessibilityRole="image" accessibilityLabel={done ? 'Mittens the cat, sitting' : 'Mittens the cat sniffing around'} style={{ width: size, height: size }}>
      {/* A soft milk glow and a small shadow under the feet, so the black cat reads on the dark ground. */}
      <Svg width={size * 1.5} height={size * 1.5} style={{ position: 'absolute', left: -size * 0.25, top: -size * 0.25 }}>
        <Defs>
          <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={colors.milk} stopOpacity={0.16} />
            <Stop offset="1" stopColor={colors.milk} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="shadow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#000" stopOpacity={0.55} />
            <Stop offset="1" stopColor="#000" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={size * 1.5} height={size * 1.5} fill="url(#glow)" />
        <Ellipse cx={size * 0.75} cy={size * 1.18} rx={size * 0.34} ry={size * 0.05} fill="url(#shadow)" />
      </Svg>
      {/* All frames stay mounted and only the opacity changes, so a frame never flickers in. */}
      {FRAMES.map((source, index) => (
        <Image key={index} source={source} fadeDuration={0} style={[StyleSheet.absoluteFill, { width: size, height: size, opacity: index === frame ? 1 : 0 }]} />
      ))}
    </View>
  )
}
