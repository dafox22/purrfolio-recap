import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useStill } from '@/components/recap/snapshot'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { useScale } from '@/components/recap/screen'
import { BigText, Disc, DiscLabel, SerifLine, useCountUp, WarmLine } from '@/components/recap/story-bits'
import { TokenLogo } from '@/components/recap/token-logo'
import { colors, DESIGN_WIDTH, easeOut, fonts } from '@/constants/theme'
import { dnaVoice } from '@/features/recap/story-texts'
import type { DnaGroup, Story } from '@/utils/api'

// Story screen 6 (boards F02_DNAa, F02_DNAb and V02_DNA_*): the big question, then which groups
// of tokens the trades went to, month by month.

type DnaData = NonNullable<Story['dna']>

const CONTENT_WIDTH = DESIGN_WIDTH - 48
const MONTH_LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']
export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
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

// A month leads with a group when it has this many trades and the group this share of them
// (the same bar as the server's quarters).
const ERA_MIN_TRADES = 3
const ERA_SHARE = 0.35

// The eras of the year by month, read from the bars: months with the same leading group are one
// era, empty months between them included. Months, not the server's quarters: a quarter put a
// September start "in summer" and an infra year that ran to July "in winter" (Foxy, 14 Dec).
export function monthEras(dna: DnaData): { group: DnaGroup; from: number; to: number }[] {
  const eras: { group: DnaGroup; from: number; to: number }[] = []
  dna.months.forEach((counts, month) => {
    const total = counts.reduce((sum, count) => sum + count, 0)
    if (total === 0) return
    let best = -1
    dna.groups.forEach((_, index) => {
      if (best === -1 || (counts[index] ?? 0) > (counts[best] ?? 0)) best = index
    })
    if (best === -1 || (counts[best] ?? 0) / total < ERA_SHARE) return
    const group = dna.groups[best].group
    const last = eras.at(-1)
    // A quiet month led by the same group carries the era on, as its bar shows (14 Dec: infra
    // bars to July read "infra until January"). Only a new era needs ERA_MIN_TRADES.
    if (last?.group === group) last.to = month
    else if (total >= ERA_MIN_TRADES) eras.push({ group, from: month, to: month })
  })
  return eras
}

// "infra until July, memes from September", or for three eras "infra, then DeFi, then memes".
// Null with fewer than two eras.
export function erasLine(dna: DnaData): string | null {
  const eras = monthEras(dna).slice(0, 3)
  if (eras.length < 2) return null
  if (eras.length === 2) return `${DNA_WORDS[eras[0].group].era} until ${MONTH_NAMES[eras[0].to]}, ${DNA_WORDS[eras[1].group].era} from ${MONTH_NAMES[eras[1].from]}`
  // A break in one group's year: "DeFi, with majors in September" ("DeFi, then majors, then DeFi"
  // read like a mistake, 14 Dec).
  if (eras[0].group === eras[2].group) {
    const { from, to } = eras[1]
    const when = from === to ? `in ${MONTH_NAMES[from]}` : `from ${MONTH_NAMES[from]} to ${MONTH_NAMES[to]}`
    return `${DNA_WORDS[eras[0].group].era}, with ${DNA_WORDS[eras[1].group].era} ${when}`
  }
  return eras.map((era) => DNA_WORDS[era.group].era).join(', then ')
}

// The gold line on top: the eras of the year when it had some, else what the top group's share
// allows (dnaVoice).
const voiceLine = (dna: DnaData): string => dnaVoice(dna, erasLine(dna))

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
const popFrames = { from: { opacity: 0, transform: [{ translateY: 6 }, { scale: 0.96 }] }, to: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] } }

// A block of the chart: a month and the place of the group in `dna.months` of that month.
interface Pick {
  month: number
  block: number
}

const BARS_PAD = 3
const BAR_WIDTH = 22
const BUBBLE_WIDTH = 178

// The colors of the blocks of one month, by their place in `dna.months`. The last number of a
// month is everything outside the shown groups.
function blockColor(dna: DnaData, block: number): string {
  return block >= dna.groups.length ? DNA_OTHER : (DNA_COLORS[block] ?? DNA_OTHER)
}

// Twelve stacked bars, one per month. Every bar is as tall as the others: it shows shares.
// A tap on a block picks it, a tap on the picked block lets it go.
function MonthBars({ dna, width, picked, onPick }: { dna: DnaData; width: number; picked: Pick | null; onPick: (pick: Pick | null) => void }) {
  const still = useStill()
  const unit = width / CONTENT_WIDTH
  const barWidth = BAR_WIDTH * unit
  const height = 110 * unit
  const gap = 2 * unit
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: BARS_PAD * unit }}>
      {dna.months.map((counts, month) => {
        const total = counts.reduce((sum, count) => sum + count, 0)
        const shown = counts.map((count, block) => ({ count, block })).filter((part) => part.count > 0)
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
              {shown.map((part) => {
                const mine = picked?.month === month && picked.block === part.block
                return (
                  <Pressable
                    key={part.block}
                    accessibilityRole="button"
                    accessibilityLabel={`${blockName(dna, part.block)} in ${MONTH_NAMES[month]}`}
                    onPress={() => onPick(mine ? null : { month, block: part.block })}
                    style={{
                      height: Math.max(3 * unit, (part.count / total) * room),
                      borderRadius: 3 * unit,
                      backgroundColor: blockColor(dna, part.block),
                      // The other blocks step back while one is picked.
                      opacity: picked && !mine ? 0.4 : 1,
                    }}
                  />
                )
              })}
            </Animated.View>
            <Text style={[styles.month, picked?.month === month && { color: colors.milk }]}>{MONTH_LETTERS[month]}</Text>
          </View>
        )
      })}
    </View>
  )
}

function blockName(dna: DnaData, block: number): string {
  const share = dna.groups[block]
  return share ? DNA_WORDS[share.group].name : 'Other'
}

// The bubble over the picked month: the group, the month and its three most traded tokens.
function TokensBubble({ dna, pick, width }: { dna: DnaData; pick: Pick; width: number }) {
  const still = useStill()
  const unit = width / CONTENT_WIDTH
  const tokens = dna.tops?.[pick.month]?.[pick.block] ?? []
  const bubbleWidth = BUBBLE_WIDTH * unit
  // The middle of the picked bar. The bubble stays inside the chart, its tip stays on the bar.
  const step = (width - 2 * BARS_PAD * unit - BAR_WIDTH * unit) / 11
  const center = BARS_PAD * unit + BAR_WIDTH * unit * 0.5 + pick.month * step
  const left = Math.min(Math.max(center - bubbleWidth / 2, 0), width - bubbleWidth)
  return (
    <Animated.View
      key={`${pick.month}-${pick.block}`}
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[
        styles.bubble,
        { left, width: bubbleWidth },
        !still && { animationName: popFrames, animationDuration: '180ms', animationTimingFunction: easeOut, animationFillMode: 'both' },
      ]}
    >
      <View style={[styles.tip, { left: center - left - 6 }]} />
      <View style={styles.bubbleHead}>
        <View style={[styles.swatch, { backgroundColor: pick.block >= dna.groups.length ? colors.quiet : blockColor(dna, pick.block) }]} />
        <Text numberOfLines={1} style={styles.bubbleGroup}>
          {blockName(dna, pick.block)}
        </Text>
        <Text style={styles.bubbleMonth}>{MONTH_NAMES[pick.month].slice(0, 3)}</Text>
      </View>
      {tokens.length === 0 ? <Text style={styles.bubbleEmpty}>Tokens without a name</Text> : null}
      {tokens.map((token, index) => (
        <View key={token.symbol + index} style={styles.bubbleRow}>
          <TokenLogo symbol={token.symbol} image={token.image} size={22} backgroundColor={colors.ink} letterStyle={styles.bubbleLetter} />
          <Text numberOfLines={1} style={styles.bubbleSymbol}>
            ${token.symbol}
          </Text>
          <Text style={styles.bubbleTrades}>
            {token.trades} {token.trades === 1 ? 'trade' : 'trades'}
          </Text>
        </View>
      ))}
    </Animated.View>
  )
}

export function Dna({ dna }: { dna: DnaData }) {
  const scale = useScale()
  const width = CONTENT_WIDTH * scale
  const top = dna.groups[0]
  const words = DNA_WORDS[top.group]
  const percent = Math.round((top.trades / dna.total) * 100)
  const shown = useCountUp(percent)
  const [picked, setPicked] = useState<Pick | null>(null)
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
      <WarmLine text={dna.mixed ? 'Why pick just one?' : words.warm} style={{ maxWidth: 222 * scale }} />
      {/* A tap anywhere outside the chart lets the picked block go. */}
      {picked ? <Pressable accessible={false} onPress={() => setPicked(null)} style={StyleSheet.absoluteFill} /> : null}
      <View accessibilityLabel={label} style={{ marginTop: 'auto' }}>
        {picked ? <TokensBubble dna={dna} pick={picked} width={width} /> : null}
        <MonthBars dna={dna} width={width} picked={picked} onPick={setPicked} />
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
  bubble: { position: 'absolute', bottom: '100%', marginBottom: 12, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 8, borderRadius: 14, backgroundColor: colors.milk, boxShadow: '0 12px 28px rgba(0,0,0,0.45)' },
  tip: { position: 'absolute', bottom: -5, width: 12, height: 12, borderRadius: 2, backgroundColor: colors.milk, transform: [{ rotate: '45deg' }] },
  bubbleHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  bubbleGroup: { flex: 1, fontFamily: fonts.bold, fontSize: 12, lineHeight: 16, color: colors.ink },
  bubbleMonth: { fontFamily: fonts.bold, fontSize: 10, lineHeight: 16, letterSpacing: 0.8, textTransform: 'uppercase', color: 'rgba(22,19,29,0.55)' },
  bubbleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  bubbleLetter: { fontFamily: fonts.black, fontSize: 10, color: colors.milk },
  bubbleSymbol: { flex: 1, fontFamily: fonts.black, fontSize: 15, lineHeight: 19, letterSpacing: -0.3, color: colors.ink },
  bubbleTrades: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 15, color: 'rgba(22,19,29,0.6)' },
  bubbleEmpty: { paddingVertical: 4, fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: 'rgba(22,19,29,0.6)' },
})
