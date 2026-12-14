import { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg'
import { Age } from '@/components/recap/age'
import { Days } from '@/components/recap/days'
import { Dna } from '@/components/recap/dna'
import { Early } from '@/components/recap/early'
import { FirstTrade } from '@/components/recap/first-trade'
import { Hold } from '@/components/recap/hold'
import { MoodDays } from '@/components/recap/mood-days'
import { SnapshotContext } from '@/components/recap/snapshot'
import { Standing } from '@/components/recap/standing'
import { TopTokens } from '@/components/recap/top-tokens'
import { CardFace } from '@/components/recap/year-card'
import { AppConfig } from '@/constants/app-config'
import { yearTitle } from '@/features/recap/story-texts'
import { useSession } from '@/features/session/session-provider'
import { colors, DESIGN_WIDTH, fonts } from '@/constants/theme'
import type { Story } from '@/utils/api'

// The share card (build notes, section 1, board F02_Share): the app's own clean picture of the
// part that was on screen.
// It carries what the user saw in the app (Foxy, 10 Dec): the part itself is drawn once more, in
// its end state, with its number, its chart or its cards, and the gold line turned into the
// user's own voice ("I kept coming back to"). Before that the card was one plain look for every
// part (label, gold line, giant word, one line) and never showed a percent. That rule is gone:
// what a story part shows may be shared. No story part shows an amount of money, a wallet
// address or a name.
// The year card keeps its own share card: the card, the goal for 2027 and where to get the app.

// The card is drawn on a base of 236 x 420 (9:16). The shared image is 1080 x 1920.
export const SHARE_WIDTH = 236
export const SHARE_HEIGHT = 420

export type SharePart = 'first' | 'days' | 'mood' | 'top' | 'hold' | 'age' | 'dna' | 'early' | 'standing'

export type ShareSpec = { kind: 'year' } | { kind: 'part'; part: SharePart }

// A story part as it is on screen. Null: the story has no data for it.
function partOf(part: SharePart, story: Story): ReactNode {
  if (part === 'first') return story.first ? <FirstTrade first={story.first} /> : null
  if (part === 'days') return story.activity ? <Days activity={story.activity} /> : null
  if (part === 'mood') return story.activity?.moodDays ? <MoodDays counts={story.activity.moodDays} /> : null
  if (part === 'top') return story.top ? <TopTokens top={story.top} /> : null
  if (part === 'hold') return story.hold ? <Hold hold={story.hold} /> : null
  if (part === 'age') return story.age ? <Age age={story.age} /> : null
  if (part === 'dna') return story.dna ? <Dna dna={story.dna} /> : null
  if (part === 'early') return story.early ? <Early early={story.early} /> : null
  return story.standing ? <Standing standing={story.standing} /> : null
}

const SHARED: string[] = ['first', 'days', 'mood', 'top', 'hold', 'age', 'dna', 'early', 'standing'] satisfies SharePart[]

// The share card of a part. Null: this part has no card (the questions and the pack).
export function shareSpecOf(part: string, story: Story): ShareSpec | null {
  if (part === 'card') return story.card ? { kind: 'year' } : null
  if (!SHARED.includes(part)) return null
  return partOf(part as SharePart, story) ? { kind: 'part', part: part as SharePart } : null
}

// A part is drawn on its board, 390 wide and as tall as 9:16 makes it, then sized to the card.
const BOARD_HEIGHT = (DESIGN_WIDTH * SHARE_HEIGHT) / SHARE_WIDTH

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
  // A recap with the example wallet says so on every card (UI check L6, 14 Dec): the trades are
  // not only the user's own.
  const { hasExample } = useSession()
  const brand = hasExample ? 'Purrfolio Recap · example wallet' : 'Purrfolio Recap'
  const width = SHARE_WIDTH * unit
  const height = SHARE_HEIGHT * unit
  const label = { fontFamily: fonts.bold, fontSize: 9 * unit, letterSpacing: 0.9 * unit, textTransform: 'uppercase' as const }
  return (
    <View style={{ width, height, backgroundColor: colors.ink, overflow: 'hidden', paddingTop: 20 * unit, paddingHorizontal: 18 * unit, paddingBottom: 16 * unit }}>
      <Lights width={width} height={height} id={id} />
      {spec.kind === 'year' ? (
        <>
          <View style={{ alignSelf: 'flex-start', height: 22 * unit, paddingHorizontal: 10 * unit, borderRadius: 11 * unit, borderWidth: Math.max(1, 0.6 * unit), borderColor: colors.line, justifyContent: 'center' }}>
            <Text style={[label, { color: colors.milk, fontSize: 8 * unit }]}>{brand}</Text>
          </View>
          <Text style={{ fontFamily: fonts.serif, fontSize: 21 * unit, lineHeight: 24 * unit, color: colors.gold, marginTop: 22 * unit }}>{yearTitle(hasExample)}</Text>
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
              {/* Not "on the dApp Store": the Recap is not there yet (14 Dec). */}
              Get yours at recap.purrfolioapp.com
            </Text>
            <Text style={[label, { color: colors.muted, fontSize: 8 * unit }]}>{AppConfig.attribution.text}</Text>
          </View>
        </>
      ) : (
        // The part itself, as on screen. Nothing in it moves and nothing in it takes a touch.
        <View pointerEvents="none" style={[styles.board, { transform: [{ scale: width / DESIGN_WIDTH }] }]}>
          <View style={{ flex: 1 }}>
            <SnapshotContext.Provider value>{partOf(spec.part, story)}</SnapshotContext.Provider>
          </View>
          <View style={styles.boardFooter}>
            <Text style={[styles.boardLabel, { color: colors.milk }]}>{brand}</Text>
            <Text style={[styles.boardLabel, { color: colors.muted }]}>{AppConfig.attribution.text}</Text>
          </View>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  // The top room is smaller than on screen: no settings button stands over the part here.
  board: { position: 'absolute', left: 0, top: 0, width: DESIGN_WIDTH, height: BOARD_HEIGHT, transformOrigin: 'left top', paddingHorizontal: 24, paddingBottom: 22 },
  boardFooter: { marginTop: 18, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  boardLabel: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.1, textTransform: 'uppercase' },
})
