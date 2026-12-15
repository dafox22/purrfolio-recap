import { SeekerConnectError } from '@solana-mobile/seeker-connect-react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import { OutlineButton, PlusIcon, PrimaryButton, WalletIcon } from '@/components/recap/buttons'
import { Fade, Rise } from '@/components/recap/motion'
import { RecapScreen, useLeave, useScale } from '@/components/recap/screen'
import { AppConfig } from '@/constants/app-config'
import { colors, fonts } from '@/constants/theme'
import { useSession } from '@/features/session/session-provider'
import { ApiError } from '@/utils/api'

// Opener (board F02_Open): the big 2026, the gold disc, sign in and the wallet list.

const floatFrames = {
  from: { transform: [{ translateY: 0 }, { rotate: '-6deg' }] },
  to: { transform: [{ translateY: -8 }, { rotate: '-6deg' }] },
}

export default function Opener() {
  const router = useRouter()
  const session = useSession()
  const scale = useScale()
  const still = useReducedMotion()
  const { leaving, leave } = useLeave()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // For looking at the line under the buttons in development builds only: /?preview=signedout
  // shows it as a signed out user sees it. Nothing else changes.
  const { preview } = useLocalSearchParams<{ preview?: string }>()
  const agrees = !session.signedIn || (__DEV__ && preview === 'signedout')

  // "See an example Recap" (Foxy, 15 Dec): before the sign in there is no wallet to add others to.
  function openExample() {
    setProblem(null)
    session.openExample()
    leave(() => router.push('/loading'))
  }

  const hero = 236 * scale
  const heroLine = hero * 0.8

  async function start() {
    setProblem(null)
    if (session.signedIn) {
      // No wallet left to read (the signed in one was taken out as a bot and the pasted ones
      // removed): the wallet list comes first.
      leave(() => router.push(session.wallets.length === 0 ? '/wallets' : '/loading'))
      return
    }
    setBusy(true)
    try {
      // A good sign in stays on the opener (build 14): it turns into the signed in state, "Open my
      // Recap" and "Add more wallets", and the recap loads only when "Open my Recap" is tapped.
      await session.signIn()
    } catch (error) {
      setProblem(signInProblem(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <RecapScreen year={false} leaving={leaving}>
      <View style={{ marginTop: 30 * scale, height: 372 * scale }}>
        <Rise>
          <Text style={[styles.hero, { fontFamily: fonts.blackItalic, fontSize: hero, lineHeight: heroLine, height: heroLine, letterSpacing: hero * -0.06 }]}>
            20
          </Text>
        </Rise>
        <Rise delay={120}>
          <Text style={[styles.hero, { color: colors.gold, fontSize: hero, lineHeight: heroLine, height: heroLine, letterSpacing: hero * -0.06 }]}>26</Text>
        </Rise>
        <Animated.View
          style={[
            styles.disc,
            { right: -6, top: 118 * scale, width: 136 * scale, height: 136 * scale, borderRadius: 68 * scale },
            still
              ? { transform: [{ rotate: '-6deg' }] }
              : {
                  animationName: floatFrames,
                  animationDuration: '4500ms',
                  animationTimingFunction: 'ease-in-out',
                  animationIterationCount: 'infinite',
                  animationDirection: 'alternate',
                },
          ]}
        >
          {/* Serif lines get a fixed width and one line: left to size themselves, Android sometimes
              measures them too narrow and the last word drops off. */}
          <Text numberOfLines={1} style={{ width: '100%', textAlign: 'center', fontFamily: fonts.serif, fontSize: 30 * scale, lineHeight: 30 * scale, color: colors.ink }}>
            your year
          </Text>
          <Text style={[styles.discLabel, { marginTop: 4 }]}>on-chain</Text>
        </Animated.View>
      </View>

      <Pressable accessibilityRole="link" onPress={() => Linking.openURL(AppConfig.attribution.url)} style={{ marginTop: 21 * scale, marginBottom: -5 * scale }}>
        {/* The line box is taller than the letters need: Android cuts the tails of y and g in a tight one. */}
        <Text numberOfLines={1} style={{ fontFamily: fonts.serif, fontSize: 32 * scale, lineHeight: 44 * scale, color: colors.milk }}>
          {AppConfig.attribution.text}
        </Text>
      </Pressable>

      <Fade style={styles.actions}>
        {problem ? <Text style={styles.problem}>{problem}</Text> : null}
        <PrimaryButton
          label={session.signedIn ? 'Open my Recap' : 'Sign in with wallet'}
          icon={<WalletIcon />}
          busy={busy}
          disabled={!session.ready}
          onPress={start}
        />
        {session.signedIn ? (
          <OutlineButton
            label="Add more wallets"
            icon={<PlusIcon />}
            note={session.checkingSeeker ? 'checking…' : `${session.walletCount} of ${session.maxWallets}`}
            onPress={() => leave(() => router.push('/wallets'))}
          />
        ) : (
          <OutlineButton label="See an example Recap" disabled={!session.ready || busy} onPress={openExample} />
        )}
        {/* Foxy's wording (10 Dec): the line names both pages with "and". A signed in user gets
            the two links alone. */}
        <View style={styles.legal}>
          {session.ready ? (
            <>
              {agrees ? <Text style={styles.legalText}>By signing in you agree to the </Text> : null}
              <LegalLink label="Terms" url={AppConfig.legal.terms} />
              <Text style={styles.legalText}> and </Text>
              <LegalLink label="Privacy" url={AppConfig.legal.privacy} />
              <Text style={styles.legalText}>.</Text>
            </>
          ) : null}
        </View>
      </Fade>
    </RecapScreen>
  )
}

// A link in the line under the buttons. It opens in the browser.
function LegalLink({ label, url }: { label: string; url: string }) {
  return (
    <Pressable accessibilityRole="link" hitSlop={{ top: 8, bottom: 10, left: 10, right: 10 }} onPress={() => Linking.openURL(url).catch(() => {})}>
      {({ pressed }) => <Text style={[styles.legalText, styles.legalLink, pressed && { opacity: 0.6 }]}>{label}</Text>}
    </Pressable>
  )
}

// One short line under the buttons when sign in did not go through. No technical details.
function signInProblem(error: unknown): string {
  if (error instanceof SeekerConnectError) {
    if (error.code === 'no-wallet-found') return 'No wallet app found on this phone.'
    if (error.code === 'authorization-declined' || error.code === 'request-declined' || error.code === 'cancelled') {
      return 'Sign in was cancelled. Tap to try again.'
    }
    // The wallet sheet closed with the back button, or the link to it broke (UI check L11, 14 Dec).
    if (error.code === 'session-closed') return 'The wallet closed before signing. Tap to try again.'
    return 'The wallet did not answer. Tap to try again.'
  }
  if (error instanceof ApiError && error.status === 401) return 'We could not check the signature. Tap to try again.'
  // No answer at all (utils/api.ts status 0): the phone is offline (UI check T1, 14 Dec).
  if (error instanceof ApiError && error.status === 0) return 'No connection. Tap to try again.'
  return 'Something went wrong on our side. Tap to try again.'
}

const styles = StyleSheet.create({
  // The padding gives the slanted digits room: Android cuts glyphs that lean out of the text box.
  hero: { color: colors.milk, fontFamily: fonts.black, marginLeft: -32, paddingHorizontal: 24, includeFontPadding: false },
  disc: {
    position: 'absolute',
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 12,
    shadowColor: '#000',
  },
  discLabel: { fontFamily: fonts.bold, fontSize: 13, letterSpacing: 1.3, textTransform: 'uppercase', color: colors.ink },
  // The line with the links sits in the bottom padding of the screen: the gap above it, its
  // lift and its height add up to the 24 the block is pulled down by, so the buttons stay where
  // they were without it, on every screen size.
  actions: { marginTop: 'auto', gap: 10, marginBottom: -24 },
  legal: { height: 16, marginTop: -2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  legalText: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.quiet },
  legalLink: { textDecorationLine: 'underline' },
  problem: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 19, color: colors.muted, textAlign: 'center', marginBottom: 4 },
})
