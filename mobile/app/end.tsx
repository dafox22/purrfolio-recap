import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import Svg, { Text as SvgText } from 'react-native-svg'
import { ArrowIcon, PrimaryButton } from '@/components/recap/buttons'
import { HeroText } from '@/components/recap/hero-text'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { RecapScreen, useScale } from '@/components/recap/screen'
import { colors, DESIGN_WIDTH, fonts } from '@/constants/theme'
import { GOALS, GoalId, goalText, useGoal } from '@/features/recap/goal'
import { useStory } from '@/features/recap/use-story'
import { useSession } from '@/features/session/session-provider'
import { openPurrfolio } from '@/utils/open-purrfolio'

// The end of the story (build notes, section 8, boards F02_GoalA and F02_Promise): the goal for
// 2027, then the Purrfolio slide. Both carry the brand bar and no progress line.

const MITTENS = require('@/assets/recap/mittens-sitting.png')
const SWIPE = 60
const fadeFrames = { from: { opacity: 0 }, to: { opacity: 1 } }

function Goal({ picked, onPick, onSet }: { picked: GoalId | null; onPick: (id: GoalId) => void; onSet: () => void }) {
  const scale = useScale()
  return (
    <>
      <Voice text="one promise for next year" style={{ marginTop: 30 }} />
      <Rise delay={250} style={{ marginTop: 14 }}>
        <HeroText size={50 * scale} leading={0.94} parts={[{ text: 'What is your goal for 2027?' }]} />
      </Rise>
      <Fade delay={400} style={{ marginTop: 16 }}>
        <Text style={styles.small}>Next year we check if you kept it.</Text>
      </Fade>
      <Fade delay={500} style={styles.grid}>
        <View accessibilityRole="radiogroup" style={styles.gridRows}>
          {GOALS.map((goal) => {
            const on = goal.id === picked
            return (
              <Pressable
                key={goal.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => onPick(goal.id)}
                style={({ pressed }) => [styles.choice, on && styles.choiceOn, pressed && { opacity: 0.8 }]}
              >
                <Text style={[styles.choiceText, on && { color: colors.ink }]}>{goal.text}</Text>
              </Pressable>
            )
          })}
        </View>
      </Fade>
      <View style={{ marginTop: 'auto' }}>
        <PrimaryButton label="Set my goal" iconAfter={<ArrowIcon />} disabled={!picked} onPress={onSet} />
      </View>
    </>
  )
}

// "2027" as a gold outline.
function OutlineYear() {
  const scale = useScale()
  const size = 146 * scale
  return (
    <Svg width={(DESIGN_WIDTH - 36) * scale} height={size * 0.86} accessibilityLabel="2027">
      <SvgText x={4} y={size * 0.78} fontFamily={fonts.black} fontSize={size} letterSpacing={size * -0.06} fill="none" stroke={colors.gold} strokeWidth={3} strokeLinejoin="round">
        2027
      </SvgText>
    </Svg>
  )
}

function PromiseSlide({ goal, onAgain }: { goal: GoalId | null; onAgain: () => void }) {
  const text = goalText(goal)
  return (
    <>
      <Voice text="next year, with a plan" style={{ marginTop: 30 }} />
      <Rise delay={200} style={{ marginTop: 12, marginLeft: -6 }}>
        <OutlineYear />
      </Rise>
      {text ? (
        <Fade delay={450} style={{ marginTop: 34 }}>
          <Text style={styles.label}>Your promise</Text>
          <Text style={styles.promise}>{text}</Text>
        </Fade>
      ) : null}
      <Fade delay={600} style={{ marginTop: 18 }}>
        <Text style={styles.copy}>Purrfolio helps you keep it and stay disciplined.</Text>
      </Fade>
      <Fade delay={900} style={styles.cat}>
        <Image source={MITTENS} style={styles.mittens} contentFit="contain" accessibilityLabel="Mittens the cat, sitting" />
        <View style={{ flex: 1, marginBottom: 14, alignItems: 'flex-start' }}>
          <View style={styles.bubble}>
            <Text style={styles.bubbleText}>I will be watching. Quietly.</Text>
          </View>
          <Fade delay={1200} style={{ marginTop: 10 }}>
            <Text style={styles.seeYou}>See you in 2027.</Text>
          </Fade>
        </View>
      </Fade>
      <Fade style={{ marginTop: 16, gap: 6 }}>
        <PrimaryButton label="Open Purrfolio" iconAfter={<ArrowIcon />} onPress={openPurrfolio} />
        <Pressable accessibilityRole="button" onPress={onAgain} style={({ pressed }) => [styles.again, pressed && { opacity: 0.6 }]}>
          <Text style={styles.againText}>Watch again</Text>
        </Pressable>
      </Fade>
    </>
  )
}

export default function EndRoute() {
  const router = useRouter()
  const session = useSession()
  const story = useStory()
  const still = useReducedMotion()
  const { goal, setGoal } = useGoal()
  const [picked, setPicked] = useState<GoalId | null>(null)
  const [slide, setSlide] = useState<'goal' | 'promise'>('goal')
  // The goal that was set before is picked again when the screen opens.
  const choice = picked ?? goal ?? null

  useEffect(() => {
    if (!session.ready) return
    if (!session.signedIn) router.replace('/')
    else if (!story) router.replace('/recap')
  }, [router, session.ready, session.signedIn, story])

  // A swipe down goes one step back, like in the story.
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, move) => move.dy > 14 && move.dy > Math.abs(move.dx) * 1.5,
        onPanResponderRelease: (_, move) => {
          if (move.dy < SWIPE) return
          if (slide === 'promise') setSlide('goal')
          else if (router.canGoBack()) router.back()
        },
      }),
    [router, slide],
  )

  return (
    <RecapScreen year="2027">
      <Animated.View
        key={slide}
        {...swipe.panHandlers}
        style={[{ flex: 1 }, !still && { animationName: fadeFrames, animationDuration: '450ms', animationTimingFunction: 'ease-out', animationFillMode: 'both' }]}
      >
        {slide === 'goal' ? (
          <Goal
            picked={choice}
            onPick={setPicked}
            onSet={() => {
              if (!choice) return
              setGoal(choice)
              setSlide('promise')
            }}
          />
        ) : (
          <PromiseSlide
            goal={choice}
            onAgain={() => {
              // Back to the intro of the same recap.
              router.dismissTo('/recap')
            }}
          />
        )}
      </Animated.View>
    </RecapScreen>
  )
}

const styles = StyleSheet.create({
  small: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: colors.muted },
  grid: { marginTop: 24 },
  gridRows: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  choice: { width: '48.5%', flexGrow: 1, minHeight: 62, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: colors.line, justifyContent: 'center' },
  choiceOn: { borderColor: colors.gold, backgroundColor: colors.gold },
  choiceText: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 18, color: colors.milk },
  label: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.1, textTransform: 'uppercase', color: colors.muted },
  promise: { fontFamily: fonts.serif, fontSize: 40, lineHeight: 44, color: colors.gold, marginTop: 6 },
  copy: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 22.4, color: colors.milk },
  cat: { marginTop: 'auto', flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  mittens: { width: 96, height: 96 },
  bubble: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, borderBottomLeftRadius: 4, backgroundColor: colors.milk },
  bubbleText: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 19, color: colors.ink },
  seeYou: { fontFamily: fonts.serif, fontSize: 26, lineHeight: 28, color: colors.gold },
  again: { height: 44, alignItems: 'center', justifyContent: 'center' },
  againText: { fontFamily: fonts.bold, fontSize: 14, color: colors.milk, textDecorationLine: 'underline' },
})
