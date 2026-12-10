import { StyleSheet, Text, View } from 'react-native'
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg'
import { DNA_WORDS } from '@/components/recap/dna'
import { MOODS, topMood } from '@/components/recap/mood-gauge'
import { CardFace } from '@/components/recap/year-card'
import { AppConfig } from '@/constants/app-config'
import { colors, fonts } from '@/constants/theme'
import type { Story } from '@/utils/api'

// The share card (build notes, section 1, board F02_Share): the app's own clean picture of the
// part that was on screen. One look for every part: the small label, the gold serif line, the
// giant word or number, one serif line, the footer.
// Privacy rule: a share card never shows amounts, wallet addresses, .sol names or percentages.
// Exact dates and counts that are not money are fine.

// The card is drawn on a base of 236 x 420 (9:16). The shared image is 1080 x 1920.
export const SHARE_WIDTH = 236
export const SHARE_HEIGHT = 420

export type SharePart = 'first' | 'days' | 'mood' | 'top' | 'hold' | 'age' | 'dna' | 'early' | 'standing' | 'card'

export type ShareSpec = { kind: 'year' } | { kind: 'plain'; voice: string; hero: string; gold: boolean; line: string }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const SEASONS = ['winter', 'spring', 'summer', 'autumn']
const two = (value: number) => String(value).padStart(2, '0')
const number = (value: number) => value.toLocaleString('en-US')
const plain = (voice: string, hero: string, line: string, gold = false): ShareSpec => ({ kind: 'plain', voice, hero, gold, line })

// What the share card of a part says, in the user's own voice. Null: this part has no card.
export function shareSpecOf(part: string, story: Story): ShareSpec | null {
  if (part === 'first' && story.first) {
    const first = story.first
    return plain('my first trade of the year', `$${first.symbol}`, `${MONTHS[first.month]} ${first.day} at ${two(first.hour)}:${two(first.minute)}`, true)
  }
  if (part === 'days' && story.activity) return plain('this year I traded on', number(story.activity.activeDays), story.activity.activeDays === 1 ? 'day' : 'days')
  if (part === 'mood' && story.activity?.moodDays) {
    // The word, never the percent.
    const word = MOODS[topMood(story.activity.moodDays)].word
    return plain('I traded most on', `${word.slice(0, 1)}${word.slice(1).toLowerCase()}`, 'days', true)
  }
  if (part === 'top' && story.top) return plain('I kept coming back to', `$${story.top.tokens[0].symbol}`, 'my most traded token', true)
  if (part === 'hold' && story.hold) {
    const hold = story.hold
    const kept = hold.held && hold.days >= 30
    return plain(kept ? 'the one I did not let go' : 'the longest I held on was', number(hold.days), `${hold.days === 1 ? 'day' : 'days'} holding $${hold.symbol}`)
  }
  if (part === 'age' && story.age) return plain('my crypto taste is from', String(story.age.year), 'on average')
  if (part === 'dna' && story.dna) {
    const dna = story.dna
    if (dna.mixed) return plain('I tried a bit of everything', 'Mixed', 'no clear favorite', true)
    const eras = dna.eras.slice(0, 3)
    const line = eras.length < 2 ? 'my 2026 DNA' : eras.map((era) => `${DNA_WORDS[era.group].era} in ${SEASONS[era.quarter]}`).join(', ')
    return plain('most of my trades went to', DNA_WORDS[dna.groups[0].group].disc, line, true)
  }
  if (part === 'early' && story.early) {
    const early = story.early
    return plain('I got in early on', `$${early.symbol}`, `from ${number(early.from)} holders to ${number(early.to)}`, true)
  }
  if (part === 'standing' && story.standing) {
    const { alive, picks } = story.standing
    const voice = alive === picks ? 'all of my picks made it' : alive === 0 ? 'none of my picks made it' : 'some of my picks made it'
    return plain(voice, number(alive), `of ${number(picks)} picks still ${alive === 1 ? 'trades' : 'trade'} today`)
  }
  if (part === 'card' && story.card) return { kind: 'year' }
  return null
}

// The two soft lights of every screen, a little stronger on the card.
function Lights({ width, height, id }: { width: number; height: number; id: string }) {
  const radius = 0.34 * Math.hypot(width, height) * 1.4
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id={`${id}Gold`} cx={width * 1.004} cy={height * 0.108} r={radius} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={colors.gold} stopOpacity={0.4} />
          <Stop offset="1" stopColor={colors.gold} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id={`${id}Silver`} cx={width * -0.116} cy={height * 1.032} r={radius} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={colors.silver} stopOpacity={0.26} />
          <Stop offset="1" stopColor={colors.silver} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={width * 1.004} cy={height * 0.108} r={radius} fill={`url(#${id}Gold)`} />
      <Circle cx={width * -0.116} cy={height * 1.032} r={radius} fill={`url(#${id}Silver)`} />
    </Svg>
  )
}

interface ShareCardProps {
  spec: ShareSpec
  story: Story
  // The goal for 2027 in words, when one is set. It is added to the year card.
  goal: string | null
  // One base pixel in layout pixels: 1 for the preview in the sheet.
  unit: number
  // A name for the gradients, different for every card on screen.
  id: string
}

export function ShareCard({ spec, story, goal, unit, id }: ShareCardProps) {
  const width = SHARE_WIDTH * unit
  const height = SHARE_HEIGHT * unit
  const label = { fontFamily: fonts.bold, fontSize: 9 * unit, letterSpacing: 0.9 * unit, textTransform: 'uppercase' as const }
  // The two footer labels share one row, so they are a little smaller.
  const footer = { fontSize: 7.5 * unit, letterSpacing: 0.6 * unit }
  return (
    <View style={{ width, height, backgroundColor: colors.ink, overflow: 'hidden', paddingTop: 20 * unit, paddingHorizontal: 18 * unit, paddingBottom: 16 * unit }}>
      <Lights width={width} height={height} id={id} />
      {spec.kind === 'year' ? (
        <>
          <View style={{ alignSelf: 'flex-start', height: 22 * unit, paddingHorizontal: 10 * unit, borderRadius: 11 * unit, borderWidth: Math.max(1, 0.6 * unit), borderColor: colors.line, justifyContent: 'center' }}>
            <Text style={[label, { color: colors.milk, fontSize: 8 * unit }]}>Purrfolio Recap</Text>
          </View>
          <Text style={{ fontFamily: fonts.serif, fontSize: 21 * unit, lineHeight: 24 * unit, color: colors.gold, marginTop: 22 * unit }}>my 2026 on Solana</Text>
          <View style={{ marginTop: 12 * unit }}>
            <CardFace story={story} scale={((SHARE_WIDTH - 36) / 342) * unit} />
          </View>
          {goal ? (
            <View style={{ marginTop: 14 * unit }}>
              <Text style={[label, { color: colors.muted, fontSize: 7 * unit }]}>My goal for 2027</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ fontFamily: fonts.serif, fontSize: 17 * unit, lineHeight: 20 * unit, color: colors.gold, marginTop: 2 * unit }}>
                {goal}
              </Text>
            </View>
          ) : null}
          <View style={{ marginTop: 'auto', gap: 5 * unit }}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.bold, fontSize: 8.5 * unit, color: colors.milk }}>
              Get yours: Purrfolio Recap on the dApp Store
            </Text>
            <Text style={[label, { color: colors.muted, fontSize: 8 * unit }]}>{AppConfig.attribution.text}</Text>
          </View>
        </>
      ) : (
        <>
          <Text style={[label, { color: colors.muted }]}>My 2026 on Solana</Text>
          <Text style={{ fontFamily: fonts.serif, fontSize: 21 * unit, lineHeight: 24 * unit, color: colors.gold, marginTop: 46 * unit }}>{spec.voice}</Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={{ fontFamily: fonts.black, fontSize: 94 * unit, lineHeight: 100 * unit, letterSpacing: -5.6 * unit, marginTop: 2 * unit, marginLeft: -4 * unit, marginRight: -6 * unit, color: spec.gold ? colors.gold : colors.milk, includeFontPadding: false }}
          >
            {spec.hero}
          </Text>
          <Text style={{ fontFamily: fonts.serif, fontSize: 27 * unit, lineHeight: 30 * unit, color: colors.milk, marginTop: 8 * unit }}>{spec.line}</Text>
          <View style={{ marginTop: 'auto', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={[label, footer, { color: colors.milk }]}>Purrfolio Recap</Text>
            <Text style={[label, footer, { color: colors.muted }]}>{AppConfig.attribution.text}</Text>
          </View>
        </>
      )}
    </View>
  )
}
