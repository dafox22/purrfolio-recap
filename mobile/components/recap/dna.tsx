import { StyleSheet, Text, View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { useScale } from '@/components/recap/screen'
import { BigText, Disc, DiscLabel, SerifLine, useCountUp, WarmLine } from '@/components/recap/story-bits'
import { colors, DESIGN_WIDTH, easeOut, fonts } from '@/constants/theme'
import type { DnaGroup, Story } from '@/utils/api'

// Story screen 6 (boards F02_DNAa, F02_DNAb and V02_DNA_*): the big question, then which groups
// of tokens the trades went to, month by month.

type DnaData = NonNullable<Story['dna']>

const CONTENT_WIDTH = DESIGN_WIDTH - 48
const MONTH_LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']
const SEASONS = ['winter', 'spring', 'summer', 'autumn']
// Gold, silver and violet by rank, everything else dark.
export const DNA_COLORS = [colors.gold, colors.silver, colors.violet]
export const DNA_OTHER = 'rgba(255,248,231,0.18)'

// Per group: the word on the disc, the name in the legend, the words under the number, the word
// in the eras line and the warm line (build notes, "DNA groups").
export const DNA_WORDS: Record<DnaGroup, { disc: string; name: string; serif: string; era: string; warm: string }> = {
  cats: { disc: 'Cats', name: 'Cat coins', serif: 'cat coins', era: 'cats', warm: 'Purrfolio approves.' },
  memes: { disc: 'Memes', name: 'Memecoins', serif: 'memecoins', era: 'memes', warm: 'You came for the jokes.' },
  depin: { disc: 'DePIN', name: 'DePIN', serif: 'DePIN', era: 'DePIN', warm: 'You like things that exist.' },
  ai: { disc: 'AI', name: 'AI agents', serif: 'AI agents', era: 'AI', warm: 'You bet on the future.' },
  rwa: { disc: 'RWA', name: 'Real world assets', serif: 'real world assets', era: 'RWA', warm: 'You like real things.' },
  gaming: { disc: 'Games', name: 'Gaming', serif: 'gaming tokens', era: 'games', warm: 'You are here to play.' },
  infra: { disc: 'Infra', name: 'Infrastructure', serif: 'infrastructure', era: 'infra', warm: 'Someone has to like the pipes.' },
  defi: { disc: 'DeFi', name: 'DeFi', serif: 'DeFi', era: 'DeFi', warm: 'You read the docs.' },
  majors: { disc: 'Majors', name: 'Big coins from other chains', serif: 'big coins from other chains', era: 'majors', warm: 'Old money, new chain.' },
}

// The gold line on top: the eras of the year when it had some, like "memes in spring, AI by autumn".
function voiceLine(dna: DnaData): string {
  if (dna.mixed) return 'you tried a bit of everything'
  const eras = dna.eras.slice(0, 3)
  if (eras.length < 2) return 'most of your trades went to'
  const said = eras.map((era, index) => `${DNA_WORDS[era.group].era} ${eras.length === 2 && index === 1 ? 'by' : 'in'} ${SEASONS[era.quarter]}`)
  return said.join(', ')
}

export function DnaQuestion() {
  const scale = useScale()
  return (
    <>
      <Voice text="the big question" size={31} delay={100} style={{ marginTop: 34 }} />
      <Rise delay={250} style={{ marginTop: 18, marginLeft: -10 }}>
        <BigText text="?" size={330 * scale} width={CONTENT_WIDTH * scale} color={colors.gold} label="" />
      </Rise>
      <Rise delay={450} style={{ marginTop: 34 }}>
        <Text accessibilityRole="header" style={[styles.question, { fontSize: 58 * scale, lineHeight: 58 * scale }]}>
          What is your investor DNA?
        </Text>
      </Rise>
    </>
  )
}

const growFrames = { from: { transform: [{ scaleY: 0 }] }, to: { transform: [{ scaleY: 1 }] } }

// Twelve stacked bars, one per month. Every bar is as tall as the others: it shows shares.
function MonthBars({ dna, width }: { dna: DnaData; width: number }) {
  const still = useReducedMotion()
  const unit = width / CONTENT_WIDTH
  const barWidth = 22 * unit
  const height = 110 * unit
  const gap = 2 * unit
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 3 * unit }}>
      {dna.months.map((counts, month) => {
        const total = counts.reduce((sum, count) => sum + count, 0)
        const shown = counts.map((count, index) => ({ count, color: DNA_COLORS[index] ?? DNA_OTHER })).filter((part) => part.count > 0)
        // The last number of a month is everything outside the shown groups.
        if (shown.length > 0 && counts[counts.length - 1] > 0) shown[shown.length - 1].color = DNA_OTHER
        const room = height - gap * Math.max(0, shown.length - 1)
        return (
          <View key={month} style={{ width: barWidth, alignItems: 'center' }}>
            <Animated.View
              style={[
                { width: barWidth, height, flexDirection: 'column-reverse', gap, transformOrigin: 'bottom' },
                !still && { animationName: growFrames, animationDuration: '500ms', animationDelay: `${400 + month * 40}ms`, animationTimingFunction: easeOut, animationFillMode: 'both' },
              ]}
            >
              {total === 0 ? <View style={{ height: 2 * unit, borderRadius: 1, backgroundColor: DNA_OTHER }} /> : null}
              {shown.map((part, index) => (
                <View key={index} style={{ height: Math.max(3 * unit, (part.count / total) * room), borderRadius: 3 * unit, backgroundColor: part.color }} />
              ))}
            </Animated.View>
            <Text style={styles.month}>{MONTH_LETTERS[month]}</Text>
          </View>
        )
      })}
    </View>
  )
}

export function Dna({ dna }: { dna: DnaData }) {
  const scale = useScale()
  const width = CONTENT_WIDTH * scale
  const top = dna.groups[0]
  const words = DNA_WORDS[top.group]
  const percent = Math.round((top.trades / dna.total) * 100)
  const shown = useCountUp(percent)
  const shares = [...dna.groups.map((share) => ({ name: DNA_WORDS[share.group].name, trades: share.trades })), ...(dna.other > 0 ? [{ name: 'Other', trades: dna.other }] : [])]
  const label = `Your trades by token group month by month as stacked bars: ${shares.map((share) => `${share.name} ${Math.round((share.trades / dna.total) * 100)} percent`).join(', ')}.`
  return (
    <>
      <Voice text={voiceLine(dna)} size={28} delay={100} style={{ marginTop: 34 }} />
      <View style={{ height: 180 * scale, marginTop: 8 }}>
        <Rise delay={250} style={{ marginLeft: -8 }}>
          <BigText text={String(shown)} fitText={String(percent)} tail="%" tailRatio={110 / 214} label={`${percent} percent`} size={214 * scale} width={width + 8} />
        </Rise>
        <View style={{ position: 'absolute', right: -8, top: 160 * scale }}>
          <Disc size={118 * scale} label={`top group: ${dna.mixed ? 'Mixed' : words.disc}`}>
            <DiscLabel text="top group" />
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.discWord, { fontSize: 30 * scale, lineHeight: 34 * scale, maxWidth: 100 * scale }]}>
              {dna.mixed ? 'Mixed' : words.disc}
            </Text>
          </Disc>
        </View>
      </View>
      <SerifLine text={dna.mixed ? 'no clear favorite' : words.serif} size={44 * scale} style={{ marginTop: 22, maxWidth: 220 * scale }} />
      <WarmLine text={dna.mixed ? 'You taste everything once.' : words.warm} style={{ maxWidth: 222 * scale }} />
      <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ marginTop: 'auto' }}>
        <MonthBars dna={dna} width={width} />
        <Fade delay={900} style={styles.legend}>
          {shares.map((share, index) => (
            <View key={share.name} style={styles.legendItem}>
              <View style={[styles.swatch, { backgroundColor: share.name === 'Other' ? DNA_OTHER : DNA_COLORS[index] }]} />
              <Text style={styles.legendText}>{share.name}</Text>
            </View>
          ))}
        </Fade>
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  question: { fontFamily: fonts.serif, color: colors.milk },
  discWord: { fontFamily: fonts.black, letterSpacing: -1.2, color: colors.ink, includeFontPadding: false, marginTop: 2 },
  month: { marginTop: 6, fontFamily: fonts.regular, fontSize: 11, lineHeight: 14, color: colors.quiet },
  legend: { marginTop: 14, flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  legendText: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.milk },
})
