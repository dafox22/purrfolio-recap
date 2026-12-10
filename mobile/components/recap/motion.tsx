import { PropsWithChildren } from 'react'
import { StyleProp, TextStyle, View, ViewStyle } from 'react-native'
import Animated from 'react-native-reanimated'
import { inMyVoice, useSnapshot, useStill } from '@/components/recap/snapshot'
import { colors, easeOut, fonts } from '@/constants/theme'

// The three ways things arrive on the boards: rise, fade and the word by word voice line.

const riseFrames = { from: { opacity: 0, transform: [{ translateY: 70 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } }
const fadeFrames = { from: { opacity: 0 }, to: { opacity: 1 } }
const wordFrames = { from: { opacity: 0, transform: [{ translateY: 10 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } }

interface MotionProps {
  delay?: number
  style?: StyleProp<ViewStyle>
}

export function Rise({ children, delay = 0, style }: PropsWithChildren<MotionProps>) {
  const still = useStill()
  return (
    <Animated.View
      style={[
        style,
        !still && {
          animationName: riseFrames,
          animationDuration: '800ms',
          animationDelay: `${delay}ms`,
          animationTimingFunction: easeOut,
          animationFillMode: 'both',
        },
      ]}
    >
      {children}
    </Animated.View>
  )
}

export function Fade({ children, delay = 0, style }: PropsWithChildren<MotionProps>) {
  const still = useStill()
  return (
    <Animated.View
      style={[
        style,
        !still && {
          animationName: fadeFrames,
          animationDuration: '600ms',
          animationDelay: `${delay}ms`,
          animationTimingFunction: 'ease-out',
          animationFillMode: 'both',
        },
      ]}
    >
      {children}
    </Animated.View>
  )
}

// The gold serif line of the cat. Words come in one after another.
export function Voice({
  text,
  size = 34,
  color = colors.gold,
  delay = 200,
  style,
}: {
  text: string
  size?: number
  color?: string
  delay?: number
  style?: StyleProp<ViewStyle>
}) {
  const still = useStill()
  const snapshot = useSnapshot()
  if (snapshot) text = inMyVoice(text)
  const textStyle: TextStyle = { fontFamily: fonts.serif, fontSize: size, lineHeight: size * 1.08, color }
  return (
    <View accessible focusable={false} accessibilityLabel={text} style={[{ flexDirection: 'row', flexWrap: 'wrap', columnGap: size * 0.22 }, style]}>
      {text.split(' ').map((word, index) => (
        <Animated.Text
          key={index}
          style={[
            textStyle,
            !still && {
              animationName: wordFrames,
              animationDuration: '500ms',
              animationDelay: `${delay + index * 80}ms`,
              animationTimingFunction: easeOut,
              animationFillMode: 'both',
            },
          ]}
        >
          {word}
        </Animated.Text>
      ))}
    </View>
  )
}
