import { Image } from 'expo-image'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { ComponentRef, useEffect, useMemo, useRef, useState } from 'react'
import { BackHandler, Keyboard, Linking, PanResponder, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import Svg, { Path, Text as SvgText } from 'react-native-svg'
import { ArrowIcon, PrimaryButton } from '@/components/recap/buttons'
import { HeroText } from '@/components/recap/hero-text'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { RecapScreen, useLeave, useScale } from '@/components/recap/screen'
import { SealButton } from '@/components/recap/seal-button'
import { colors, DESIGN_WIDTH, fonts } from '@/constants/theme'
import { goalFromText, GoalId, goalsFor, goalText, useGoal } from '@/features/recap/goal'
import { cleanOwn, finalOwn, hasBlocked, OWN_MAX_CHARS, OWN_MAX_WORDS, ownWords } from '@/features/recap/own-goal'
import { explorerUrl, Sealed, SealError, SealPhase, useSeal } from '@/features/recap/seal'
import { useStory } from '@/features/recap/use-story'
import { useSession } from '@/features/session/session-provider'
import { openPurrfolio } from '@/utils/open-purrfolio'

// The end of the story (build notes, section 8, boards F02_GoalA and F02_Promise): the goal for
// 2027, then the Purrfolio slide. Both carry the brand bar and no progress line. "Other" opens a
// field for a goal in the user's own words (board V02_GoalOther).
// The goal can be sealed onchain: a note on Solana that the signed in wallet signs and our
// backend pays for (features/recap/seal.ts). When the server cannot seal, both slides stay as
// they were before sealing: one "Set my goal" button and no word about a seal.
// A wallet seals once. With a sealed goal the screen opens on the Purrfolio slide with that
// goal, and the goal screen is not shown again: the promise is made.
// The example Recap (build 13) has nobody to make a promise: no goal and no seal, only the last
// slide with the way to a Recap of one's own.

const MITTENS = require('@/assets/recap/mittens-sitting.png')
const SWIPE = 60
const fadeFrames = { from: { opacity: 0 }, to: { opacity: 1 } }

// A small pencil before "Other".
function PencilIcon({ color }: { color: string }) {
  return (
    <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M4 20l1-5L16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 2zM14.5 5.5l3 3" />
    </Svg>
  )
}

// What went wrong with a seal, in one line above the button.
const SEAL_ERRORS: Record<SealError, string> = {
  closed: 'You closed your wallet. Your goal is not sealed yet.',
  failed: 'That did not go through. Nothing was sent, try again.',
  limit: 'No tries left for this wallet. You can still just set your goal.',
  empty: "We can't cover the fee right now. Set your goal and seal it later.",
  slow: 'Solana has not answered yet. Tap again in a moment.',
  busy: 'Your wallet may still be finishing the last try. Wait a minute, then tap again.',
}

// What the goal screen needs to know about the seal. `on`: the server can seal.
interface SealView {
  on: boolean
  phase: SealPhase
  error: SealError | null
}

interface GoalProps {
  // The choices for this story (goalsFor).
  goals: ReturnType<typeof goalsFor>
  picked: GoalId | null
  own: string
  seal: SealView
  onPick: (id: GoalId) => void
  onOwn: (text: string) => void
  onSet: () => void
  onSeal: () => void
}

function Goal({ goals, picked, own, seal, onPick, onOwn, onSet, onSeal }: GoalProps) {
  // While the wallet is open, and while Solana confirms, the goal cannot change.
  const busy = seal.phase !== 'idle'
  // "Other" with nothing written is no goal yet: it would seal "My own goal" for good (UI check T4, 14 Dec).
  const ready = picked !== null && (picked !== 'other' || finalOwn(own).length > 0)
  const scale = useScale()
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  const box = useRef<ComponentRef<typeof View>>(null)
  const field = useRef<ComponentRef<typeof TextInput>>(null)
  // The keyboard opens on a tap on "Other", not when the screen opens with "Other" picked before.
  const [tapped, setTapped] = useState(false)
  // True after the filter took something out of what was typed. The field then says why.
  const [blocked, setBlocked] = useState(false)
  // The height of the words in the field, measured on a copy of them. The field does not always
  // grow by itself when the filter rewrites what was typed.
  const [fieldHeight, setFieldHeight] = useState(0)
  // How far the keyboard covers the page. While it is up the page ends at the keyboard and the
  // heading steps aside, so the choices, the field and the button all sit above the keyboard.
  // On a small screen the page can still move.
  const [covered, setCovered] = useState(0)
  const typing = covered > 0
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', (event) => {
      box.current?.measureInWindow((_x, top, _width, height) => setCovered(Math.max(0, top + height - event.endCoordinates.screenY)))
    })
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      setCovered(0)
      // Android keeps the field in focus when the keyboard is closed with back. Let go of it, so
      // the next tap on "Other" opens the keyboard again.
      field.current?.blur()
      scroll.current?.scrollTo({ y: 0, animated: false })
    })
    return () => {
      shown.remove()
      hidden.remove()
    }
  }, [])
  return (
    <View ref={box} collapsable={false} style={{ flex: 1, paddingBottom: covered }}>
      <ScrollView
        ref={scroll}
        scrollEnabled={typing}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1 }}
        onContentSizeChange={() => typing && scroll.current?.scrollToEnd({ animated: true })}
        onLayout={() => typing && scroll.current?.scrollToEnd({ animated: true })}
      >
        <View style={typing && styles.aside}>
          <Voice text="one promise for next year" style={{ marginTop: 30 }} />
          <Rise delay={250} style={{ marginTop: 14 }}>
            <HeroText size={50 * scale} leading={0.94} parts={[{ text: 'What is your goal for 2027?' }]} />
          </Rise>
          <Fade delay={400} style={{ marginTop: 16 }}>
            <Text style={styles.small}>Next year we check if you kept it.</Text>
          </Fade>
        </View>
        <Fade delay={500} style={styles.grid}>
          <View accessibilityRole="radiogroup" style={styles.gridRows}>
            {goals.map((goal) => {
              const on = goal.id === picked
              return (
                <Pressable
                  key={goal.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  disabled={busy}
                  onPress={() => {
                    if (goal.id === 'other') {
                      setTapped(true)
                      field.current?.focus()
                    } else Keyboard.dismiss()
                    onPick(goal.id)
                  }}
                  style={({ pressed }) => [styles.choice, on && styles.choiceOn, pressed && { opacity: 0.8 }]}
                >
                  {goal.id === 'other' ? <PencilIcon color={on ? colors.ink : colors.milk} /> : null}
                  <Text style={[styles.choiceText, on && { color: colors.ink }]}>{goal.text}</Text>
                </Pressable>
              )
            })}
          </View>
          {picked === 'other' ? (
            <View style={styles.own}>
              <Text
                accessible={false}
                importantForAccessibility="no"
                style={[styles.ownInput, styles.ownMeasure]}
                onLayout={(event) => setFieldHeight(Math.ceil(event.nativeEvent.layout.height))}
              >
                {own || ' '}
              </Text>
              <TextInput
                ref={field}
                autoFocus={tapped}
                multiline
                editable={!busy}
                value={own}
                onChangeText={(text) => {
                  setBlocked(hasBlocked(text))
                  onOwn(cleanOwn(text))
                }}
                placeholder="Write your own goal"
                placeholderTextColor="rgba(255,200,87,0.45)"
                selectionColor={colors.gold}
                cursorColor={colors.gold}
                maxLength={OWN_MAX_CHARS}
                autoCapitalize="sentences"
                autoCorrect={false}
                returnKeyType="done"
                submitBehavior="blurAndSubmit"
                accessibilityLabel="Your own goal for 2027"
                style={[styles.ownInput, fieldHeight > 0 && { height: fieldHeight }]}
              />
              <View style={styles.ownRow}>
                <Text style={[styles.ownNote, blocked && { color: colors.milk }]}>{blocked ? 'Letters and numbers up to 99 only' : 'Your own words'}</Text>
                <Text style={styles.ownNote}>
                  {ownWords(own)} / {OWN_MAX_WORDS} words
                </Text>
              </View>
            </View>
          ) : null}
          {/* Only where the goal can be sealed: a goal that is just set never leaves the phone. */}
          {picked === 'other' && seal.on ? <Text style={styles.ownWarning}>Don&apos;t write anything personal. It stays public on Solana forever.</Text> : null}
        </Fade>
        {seal.on ? (
          <View style={{ marginTop: 'auto', paddingTop: 16 }}>
            {seal.error && !busy ? (
              <Text accessibilityLiveRegion="polite" style={styles.sealError}>
                {SEAL_ERRORS[seal.error]}
              </Text>
            ) : null}
            <SealButton phase={seal.phase} disabled={!ready} onPress={onSeal} />
            <Text style={styles.sealNote}>
              {busy ? 'Approve it there. It only writes a note, no tokens move.' : "Your goal goes publicly on Solana for anyone to see and can't be deleted. The fee is on us."}
            </Text>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: !ready || busy }} disabled={!ready || busy} onPress={onSet} style={({ pressed }) => [styles.just, (pressed || !ready || busy) && { opacity: 0.5 }]}>
              <Text style={styles.againText}>Just set my goal</Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ marginTop: 'auto', paddingTop: 20 }}>
            <PrimaryButton label="Set my goal" iconAfter={<ArrowIcon />} disabled={!ready} onPress={onSet} />
          </View>
        )}
      </ScrollView>
    </View>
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

// `seal`: off when the server cannot seal, otherwise the seal of this goal, or null without one.
// `onOwn`: in the example Recap, the way back to the sign in. It takes the place of Purrfolio's button.
function PromiseSlide({ text, seal, onAgain, onOwn }: { text: string | null; seal: 'off' | Sealed | null; onAgain: () => void; onOwn?: () => void }) {
  const says = seal === 'off' ? 'I will be watching. Quietly.' : seal ? 'I will be watching.' : "A promise you only say is easier to break than one that's written down."
  return (
    <>
      <Voice text="next year, with a plan" style={{ marginTop: 30 }} />
      <Rise delay={200} style={{ marginTop: 12, marginLeft: -6 }}>
        <OutlineYear />
      </Rise>
      {text ? (
        <Fade delay={450} style={{ marginTop: 34 }}>
          <Text style={styles.label}>Your promise</Text>
          {/* An own goal can be long: it gets smaller before it takes a third line. */}
          <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6} style={styles.promise}>
            {text}
          </Text>
        </Fade>
      ) : null}
      <Fade delay={600} style={{ marginTop: 18 }}>
        <Text style={styles.copy}>Purrfolio helps you keep it and stay disciplined.</Text>
      </Fade>
      <Fade delay={900} style={styles.cat}>
        <Image source={MITTENS} style={styles.mittens} contentFit="contain" accessibilityLabel="Mittens the cat, sitting" />
        <View style={{ flex: 1, marginBottom: 14, alignItems: 'flex-start' }}>
          <View style={styles.bubble}>
            <Text style={styles.bubbleText}>{says}</Text>
          </View>
          <Fade delay={1200} style={{ marginTop: 10 }}>
            <Text style={styles.seeYou}>See you in 2027.</Text>
          </Fade>
        </View>
      </Fade>
      <Fade style={{ marginTop: 16, gap: 6 }}>
        {seal === 'off' ? null : seal ? (
          <View style={styles.sealedRow}>
            <Text style={styles.sealedText}>Sealed on Solana</Text>
            <Pressable accessibilityRole="link" hitSlop={10} onPress={() => Linking.openURL(explorerUrl(seal.signature)).catch(() => {})} style={({ pressed }) => pressed && { opacity: 0.6 }}>
              <Text style={styles.sealedLink}>View transaction</Text>
            </Pressable>
          </View>
        ) : (
          <Text style={styles.unsealed}>Not sealed this time. Go back and seal it, and Purrfolio will keep an eye on it.</Text>
        )}
        {onOwn ? (
          <PrimaryButton label="Get my own Recap" iconAfter={<ArrowIcon />} onPress={onOwn} />
        ) : (
          <PrimaryButton label="Open Purrfolio" iconAfter={<ArrowIcon />} onPress={openPurrfolio} />
        )}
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
  const { leaving, leave } = useLeave()
  const sealing = useSeal()
  // In development the states of the seal can be looked at alone, with no wallet and no server:
  // /end?preview=seal, wallet, sealing, closed, failed, limit, empty, slow, sealed or unsealed.
  const { preview } = useLocalSearchParams<{ preview?: string }>()
  const previewing = __DEV__ && Boolean(preview)
  const [picked, setPicked] = useState<GoalId | null>(null)
  const [typed, setTyped] = useState<string | null>(null)
  const [slide, setSlide] = useState<'goal' | 'promise'>('goal')
  // A preview of the second slide opens on it, also when the screen is open already.
  const [previewed, setPreviewed] = useState<string | undefined>(undefined)
  if (previewing && previewed !== preview) {
    setPreviewed(preview)
    setSlide(preview === 'sealed' || preview === 'unsealed' ? 'promise' : 'goal')
  }
  // Nothing is picked when the screen opens, also when a goal was set before (Foxy, 10 Dec):
  // a seal is for good, so the choice is made by a tap every time. Words typed under "Other"
  // before are kept in its field.
  const choice = picked
  const own = typed ?? goal?.own ?? ''
  const text = choice ? goalText({ id: choice, own }) : null
  const sealView: SealView = previewing
    ? {
        on: true,
        phase: preview === 'wallet' || preview === 'sealing' ? preview : 'idle',
        error: preview === 'closed' || preview === 'failed' || preview === 'limit' || preview === 'empty' || preview === 'slow' ? preview : null,
      }
    : { on: sealing.enabled === true, phase: sealing.phase, error: sealing.error }
  const busy = sealView.phase !== 'idle'
  // The goal this wallet sealed. It is the promise from then on, whatever is picked on the phone.
  const locked = previewing ? null : sealing.sealed
  const sealedNow: 'off' | Sealed | null = previewing ? (preview === 'sealed' ? { goal: text ?? '', signature: '' } : null) : sealing.enabled !== true ? 'off' : locked
  const shown = locked || session.example ? 'promise' : slide
  const lockedGoal = locked?.goal ?? null

  // The goal on the phone (the share card carries it) follows the sealed one, also on a phone
  // that never saw the seal being made.
  useEffect(() => {
    if (!lockedGoal || goal === undefined || goalText(goal) === lockedGoal) return
    setGoal(goalFromText(lockedGoal, goal?.own))
  }, [goal, lockedGoal, setGoal])

  useEffect(() => {
    if (!session.ready) return
    if (!session.signedIn && !session.example) router.replace('/')
    else if (!story) router.replace('/recap')
  }, [router, session.example, session.ready, session.signedIn, story])

  // The system back on the promise goes to the goal, like a swipe down.
  useEffect(() => {
    // With a sealed goal there is no goal slide to go back to: back leaves the screen.
    if (locked || (slide !== 'promise' && !busy)) return
    const handler = BackHandler.addEventListener('hardwareBackPress', () => {
      // No way back while a seal is on its way.
      if (!busy) setSlide('goal')
      return true
    })
    return () => handler.remove()
  }, [busy, locked, slide])

  // A swipe down goes one step back, like in the story.
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, move) => move.dy > 14 && move.dy > Math.abs(move.dx) * 1.5,
        onPanResponderRelease: (_, move) => {
          if (move.dy < SWIPE || busy) return
          if (slide === 'promise' && !locked) setSlide('goal')
          else if (router.canGoBack()) router.back()
        },
      }),
    [busy, locked, router, slide],
  )

  return (
    <RecapScreen year="2027" leaving={leaving}>
      <Animated.View
        key={shown}
        {...swipe.panHandlers}
        style={[{ flex: 1 }, !still && { animationName: fadeFrames, animationDuration: '450ms', animationTimingFunction: 'ease-out', animationFillMode: 'both' }]}
      >
        {shown === 'goal' ? (
          <Goal
            goals={goalsFor(story?.dna?.groups[0]?.group, goal?.id)}
            picked={choice}
            own={own}
            seal={sealView}
            onPick={(id) => {
              sealing.clearError()
              setPicked(id)
            }}
            onOwn={setTyped}
            onSet={() => {
              if (!choice) return
              Keyboard.dismiss()
              setGoal({ id: choice, own })
              // A seal whose end nobody knows yet gets one more look.
              sealing.recheck()
              setSlide('promise')
            }}
            onSeal={() => {
              if (!choice || !text || previewing) return
              Keyboard.dismiss()
              // The goal is set when its seal is confirmed. After an error the screen stays.
              sealing
                .seal(text)
                .then((sealed) => {
                  if (!sealed) return
                  setGoal({ id: choice, own })
                  setSlide('promise')
                })
                .catch(() => {})
            }}
          />
        ) : (
          <PromiseSlide
            text={lockedGoal ?? text}
            seal={sealedNow}
            onOwn={session.example ? () => leave(() => router.dismissTo('/')) : undefined}
            onAgain={() => {
              // Back to the intro of the same recap.
              leave(() => router.dismissTo('/recap'))
            }}
          />
        )}
      </Animated.View>
    </RecapScreen>
  )
}

const styles = StyleSheet.create({
  aside: { height: 0, overflow: 'hidden' },
  small: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: colors.muted },
  grid: { marginTop: 24 },
  gridRows: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  choice: { width: '48.5%', flexGrow: 1, minHeight: 62, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 8 },
  choiceOn: { borderColor: colors.gold, backgroundColor: colors.gold },
  choiceText: { flex: 1, fontFamily: fonts.bold, fontSize: 15, lineHeight: 18, color: colors.milk },
  own: { marginTop: 12, paddingTop: 10, paddingBottom: 12, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,248,231,0.3)' },
  ownInput: { padding: 0, minHeight: 34, fontFamily: fonts.serif, fontSize: 26, lineHeight: 32, color: colors.gold, textAlignVertical: 'top' },
  ownMeasure: { position: 'absolute', left: 16, right: 16, top: 10, opacity: 0 },
  ownRow: { marginTop: 6, flexDirection: 'row', justifyContent: 'space-between' },
  ownNote: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.quiet },
  ownWarning: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.muted, marginTop: 8, paddingHorizontal: 16 },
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
  sealError: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18, color: colors.silver, textAlign: 'center', marginBottom: 12 },
  sealNote: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.quiet, textAlign: 'center', marginTop: 10, paddingHorizontal: 8, minHeight: 32 },
  just: { height: 44, marginTop: 2, alignItems: 'center', justifyContent: 'center' },
  sealedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, marginBottom: 6 },
  sealedText: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18, color: colors.milk },
  sealedLink: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18, color: colors.gold, textDecorationLine: 'underline' },
  unsealed: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.quiet, textAlign: 'center', marginBottom: 6, paddingHorizontal: 8 },
})
