import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { ArrowIcon } from '@/components/recap/buttons'
import { HeroText } from '@/components/recap/hero-text'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { useScale } from '@/components/recap/screen'
import { colors, fonts } from '@/constants/theme'

// Story screen 3, part 1 (board F02_GuessA): which token did you trade the most? A tap answers:
// the right token turns gold, a wrong pick turns silver, the rest fades. One line shows, and after
// about 1.1 s the answer part comes by itself (Foxy, 10 Dec: a little sooner than the 1.7 s before). A swipe or the arrow skips the guess.

const ANSWER_AFTER_MS = 1100

// A fixed shuffle would always put the right token in the same place, so the order is drawn once
// per visit of the screen.
function shuffled<T>(items: T[]): T[] {
  const list = [...items]
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

export function QuickGuess({ symbols, onAnswered }: { symbols: string[]; onAnswered: () => void }) {
  const scale = useScale()
  // The first symbol is the right answer. The choices are told apart by their place in the
  // list: two tokens can carry the same ticker.
  const right = 0
  const [options] = useState(() => shuffled(symbols.map((_, place) => place)))
  const [picked, setPicked] = useState<number | null>(null)

  useEffect(() => {
    if (picked === null) return
    const timer = setTimeout(onAnswered, ANSWER_AFTER_MS)
    return () => clearTimeout(timer)
  }, [onAnswered, picked])

  return (
    <>
      <Voice text="quick one" size={31} delay={100} style={{ marginTop: 34 }} />
      <Rise delay={250} style={{ marginTop: 14 }}>
        <HeroText size={50 * scale} leading={0.94} parts={[{ text: 'Which token did you ' }, { text: 'trade the most?', color: colors.gold }]} />
      </Rise>
      <View style={{ gap: 12, marginTop: 30 }}>
        {options.map((place, index) => {
          const symbol = symbols[place]
          const isRight = place === right
          const tone = picked === null ? 'open' : isRight ? 'right' : place === picked ? 'wrong' : 'faded'
          return (
            <Fade key={place} delay={450 + index * 90}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`$${symbol}`}
                accessibilityState={{ disabled: picked !== null, selected: place === picked }}
                disabled={picked !== null}
                onPress={() => setPicked(place)}
                style={({ pressed }) => [styles.option, tone === 'right' && styles.right, tone === 'wrong' && styles.wrong, tone === 'faded' && { opacity: 0.35 }, pressed && { opacity: 0.75 }]}
              >
                <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.symbol, (tone === 'right' || tone === 'wrong') && { color: colors.ink }]}>
                  ${symbol}
                </Text>
                <ArrowIcon color={tone === 'right' || tone === 'wrong' ? colors.ink : colors.milk} />
              </Pressable>
            </Fade>
          )
        })}
      </View>
      {picked !== null ? (
        <Fade key="answer" style={{ marginTop: 22 }}>
          <Text style={[styles.line, { color: colors.gold }]}>{picked === right ? 'You know yourself.' : 'Even you did not see that coming.'}</Text>
        </Fade>
      ) : (
        <Fade key="tease" delay={800} style={{ marginTop: 22 }}>
          <Text style={styles.line}>We already know.</Text>
        </Fade>
      )}
    </>
  )
}

const styles = StyleSheet.create({
  option: {
    height: 74,
    paddingHorizontal: 26,
    borderRadius: 37,
    borderWidth: 1,
    borderColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  right: { backgroundColor: colors.gold, borderColor: colors.gold },
  wrong: { backgroundColor: colors.silver, borderColor: colors.silver },
  symbol: { flex: 1, fontFamily: fonts.black, fontSize: 32, letterSpacing: -1.3, color: colors.milk, includeFontPadding: false },
  line: { fontFamily: fonts.serif, fontSize: 26, lineHeight: 30, color: colors.muted },
})
