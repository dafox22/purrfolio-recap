import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { colors, fonts } from '@/constants/theme'

// The big headline of a screen, with very tight lines (0.88 to 0.9 of the font size on the boards).
// Android cuts every glyph at its line box when the line height is smaller than the font, so tails
// of g and y would vanish. So the text is measured once, then every line is drawn as its own Text
// with a roomy line height, and the lines are pulled together with a negative margin.

export interface HeroPart {
  text: string
  color?: string
}

const ROOMY = 1.3

export function HeroText({ parts, size, leading = 0.9 }: { parts: HeroPart[]; size: number; leading?: number }) {
  const [lines, setLines] = useState<string[] | null>(null)
  const full = parts.map((part) => part.text).join('')
  const font = { fontFamily: fonts.black, fontSize: size, letterSpacing: size * -0.06, includeFontPadding: false }

  // Colour of every character, so a line can be cut into its coloured runs.
  const colorAt: string[] = []
  for (const part of parts) for (let i = 0; i < part.text.length; i++) colorAt.push(part.color ?? colors.milk)

  // Where each line starts in the full text.
  const starts: number[] = []
  let total = 0
  for (const line of lines ?? []) {
    starts.push(total)
    total += line.length
  }

  return (
    <View accessible focusable={false} accessibilityRole="header" accessibilityLabel={full}>
      <Text
        style={[font, styles.measure, { lineHeight: size * ROOMY }]}
        onTextLayout={(event) => {
          const next = event.nativeEvent.lines.map((line) => line.text)
          if (next.length > 0) setLines(next)
        }}
      >
        {full}
      </Text>
      {(lines ?? []).map((line, index) => {
        const runs: HeroPart[] = []
        for (let i = 0; i < line.length; i++) {
          const color = colorAt[starts[index] + i] ?? colors.milk
          const last = runs[runs.length - 1]
          if (last && last.color === color) last.text += line[i]
          else runs.push({ text: line[i], color })
        }
        return (
          <Text
            key={index}
            numberOfLines={1}
            style={[font, { lineHeight: size * ROOMY, marginTop: index === 0 ? size * ((leading - ROOMY) / 2) : size * (leading - ROOMY) }]}
          >
            {runs.map((run, position) => (
              <Text key={position} style={{ color: run.color }}>
                {run.text.replace(/\n$/, '')}
              </Text>
            ))}
          </Text>
        )
      })}
      {/* Takes back the extra room under the last line. */}
      <View style={{ marginTop: size * ((leading - ROOMY) / 2) }} />
    </View>
  )
}

const styles = StyleSheet.create({
  measure: { position: 'absolute', left: 0, right: 0, opacity: 0 },
})
