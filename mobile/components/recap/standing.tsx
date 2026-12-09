import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { useScale } from '@/components/recap/screen'
import { BigText, Disc, DiscLabel, SerifLine, useCountUp, WarmLine } from '@/components/recap/story-bits'
import { colors, DESIGN_WIDTH, fonts } from '@/constants/theme'
import type { Story } from '@/utils/api'

// Story screen 8 (board F02_Standing): how many of the tokens bought this year still trade. One
// dot per token. They all start gold, then the dead ones blink twice together and go out.

type StandingData = NonNullable<Story['standing']>

const CONTENT_WIDTH = DESIGN_WIDTH - 48
// The dots fill in, stay full for a moment, then the dead ones blink and fade (1 s in all).
const BLINK_AT = 2010
const BLINK_MS = 1000
const COUNT_AT = 2700
const COUNT_MS = 450
// Columns to try, from the 12 of the board. More picks get smaller dots.
const GRIDS = [12, 16, 20, 24, 30, 36, 48]
const MAX_HEIGHT = 170

const blinkFrames = {
  '0%': { opacity: 1, transform: [{ scale: 1 }] },
  '14%': { opacity: 0.1 },
  '28%': { opacity: 1 },
  '42%': { opacity: 0.1 },
  '56%': { opacity: 1 },
  '72%': { opacity: 1, transform: [{ scale: 1 }] },
  '100%': { opacity: 0, transform: [{ scale: 0.4 }] },
}

function warmLine(share: number): string {
  if (share >= 0.6) return 'You pick survivors.'
  if (share >= 0.4) return 'Half made it.\nThat is still a lot in our world.'
  return 'You like moon shots?'
}

function voiceLine(data: StandingData): string {
  if (data.alive === data.picks) return 'all of your picks made it'
  if (data.alive === 0) return 'none of your picks made it'
  return 'some of your picks made it'
}

// The dot size and the columns that fit this many picks.
function gridFor(picks: number) {
  for (const columns of GRIDS) {
    const dot = columns === 12 ? 20 : CONTENT_WIDTH / (columns * 1.45)
    const step = dot * 1.5
    const rows = Math.ceil(picks / columns)
    if ((rows - 1) * step + dot <= MAX_HEIGHT || columns === GRIDS[GRIDS.length - 1]) return { columns, dot, step, rows }
  }
  return { columns: 12, dot: 20, step: 30, rows: Math.ceil(picks / 12) }
}

// Counts up to the number of gone tokens while their dots fade.
function useLateCount(target: number) {
  const still = useReducedMotion()
  const [shown, setShown] = useState(still ? target : 0)
  useEffect(() => {
    if (still) return
    let frame = 0
    const started = Date.now() + COUNT_AT
    const tick = () => {
      const share = Math.min(1, Math.max(0, (Date.now() - started) / COUNT_MS))
      setShown(Math.round(target * share))
      if (share < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [still, target])
  return still ? target : shown
}

function Dots({ data, width }: { data: StandingData; width: number }) {
  const still = useReducedMotion()
  const unit = width / CONTENT_WIDTH
  const grid = gridFor(data.picks)
  const dot = grid.dot * unit
  const gone = data.picks - data.alive
  const shownGone = useLateCount(gone)
  const height = ((grid.rows - 1) * grid.step + grid.dot) * unit
  const border = Math.max(1, dot * 0.1)
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${data.picks} dots for the ${data.picks} tokens you picked. ${data.alive} still trade today, ${gone} are gone.`}
    >
      <View style={styles.labels}>
        <Text style={[styles.label, { color: colors.gold }]}>Still trading</Text>
        <Text style={[styles.label, { color: colors.quiet }]}>Gone</Text>
      </View>
      <Fade delay={550} style={{ height, marginTop: 12 }}>
        {Array.from({ length: data.picks }, (_, index) => {
          const left = (index % grid.columns) * ((width - dot) / (grid.columns - 1))
          const top = Math.floor(index / grid.columns) * grid.step * unit
          const place = { position: 'absolute' as const, left, top, width: dot, height: dot, borderRadius: dot / 2 }
          if (index < data.alive) return <View key={index} style={[place, { backgroundColor: colors.gold }]} />
          return (
            <View key={index} style={[place, { borderWidth: border, borderColor: 'rgba(255,248,231,0.45)' }]}>
              {still ? null : (
                <Animated.View
                  style={{
                    position: 'absolute',
                    left: -border,
                    top: -border,
                    width: dot,
                    height: dot,
                    borderRadius: dot / 2,
                    backgroundColor: colors.gold,
                    animationName: blinkFrames,
                    animationDuration: `${BLINK_MS}ms`,
                    animationDelay: `${BLINK_AT}ms`,
                    animationTimingFunction: 'linear',
                    animationFillMode: 'both',
                  }}
                />
              )}
            </View>
          )
        })}
      </Fade>
      <Text style={styles.gone}>{gone > 0 ? shownGone : ' '}</Text>
    </View>
  )
}

export function Standing({ standing }: { standing: StandingData }) {
  const scale = useScale()
  const width = CONTENT_WIDTH * scale
  const shown = useCountUp(standing.alive)
  return (
    <>
      <Voice text={voiceLine(standing)} size={31} delay={100} style={{ marginTop: 34 }} />
      <View style={{ height: 196 * scale, marginTop: 8 }}>
        <Rise delay={250} style={{ marginLeft: -8 }}>
          <BigText text={String(shown)} fitText={String(standing.alive)} label={`${standing.alive} of ${standing.picks} picks still trade today`} size={236 * scale} width={width + 8} />
        </Rise>
        <View style={{ position: 'absolute', right: 4, top: 84 * scale }}>
          <Disc size={124 * scale} label={`out of ${standing.picks} picks`}>
            <DiscLabel text="out of" />
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.picks, { fontSize: 46 * scale, lineHeight: 48 * scale, maxWidth: 104 * scale }]}>
              {standing.picks}
            </Text>
            <DiscLabel text="picks" />
          </Disc>
        </View>
      </View>
      <SerifLine text={standing.alive === 1 ? 'still trades today' : 'still trade today'} size={44 * scale} style={{ marginTop: 22 }} />
      <WarmLine text={warmLine(standing.alive / standing.picks)} />
      <View style={{ marginTop: 'auto' }}>
        <Dots data={standing} width={width} />
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  picks: { fontFamily: fonts.black, letterSpacing: -2.3, color: colors.ink, includeFontPadding: false, marginTop: 2 },
  labels: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.1, textTransform: 'uppercase' },
  gone: { marginTop: 8, textAlign: 'right', fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.quiet },
})
