import { Text } from 'react-native'
import { colors, fonts } from '@/constants/theme'

// The big headline (mobile/components/recap/hero-text.tsx). The app draws every line on its own,
// because Android cuts the tails of letters at a tight line. A browser does not cut them.

export interface HeroPart {
  text: string
  color?: string
}

export function HeroText({ parts, size, leading = 0.9 }: { parts: HeroPart[]; size: number; leading?: number }) {
  return (
    <Text accessibilityRole="header" style={{ fontFamily: fonts.black, fontSize: size, letterSpacing: size * -0.06, lineHeight: size * leading, color: colors.milk }}>
      {parts.map((part, index) => (
        <Text key={index} style={{ color: part.color ?? colors.milk }}>
          {part.text}
        </Text>
      ))}
    </Text>
  )
}
