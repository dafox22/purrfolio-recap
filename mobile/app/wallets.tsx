import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { CloseIcon, PrimaryButton } from '@/components/recap/buttons'
import { Fade, Voice } from '@/components/recap/motion'
import { RecapScreen } from '@/components/recap/screen'
import { AppConfig } from '@/constants/app-config'
import { colors, fonts } from '@/constants/theme'
import { MAX_WALLETS, shortAddress, useSession } from '@/features/session/session-provider'

// The wallet list behind "Add more wallets". There is no board for it: built in the opener's style.
// Extra wallets are pasted addresses. Only the wallet you sign in with needs a signature.
// Only for a signed in user (Foxy, 15 Dec): how many wallets there may be depends on that wallet.

const SIGN_OUT_CONFIRM_MS = 4000

const MESSAGES = {
  invalid: 'That does not look like a Solana wallet address.',
  repeated: 'That wallet is already on the list.',
  full: 'Ten wallets is the limit.',
  // Without a Seeker Genesis Token there is only the wallet you signed in with (Foxy, 15 Dec; the
  // words of build 8).
  one: 'Unlock up to 10 wallets with a Seeker Genesis Token.',
}
const CHECKING = 'Checking your Seeker Genesis Token…'

export default function Wallets() {
  const router = useRouter()
  const session = useSession()
  const [text, setText] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  // Sign out asks once (UI check L13, 14 Dec): the first tap turns the link into "Tap again",
  // which goes back after a few seconds.
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => setLeaving(false), SIGN_OUT_CONFIRM_MS)
    return () => clearTimeout(timer)
  }, [leaving])
  // After a sign out there is no list: back to the opener.
  useEffect(() => {
    if (session.ready && !session.signedIn) router.dismissTo('/')
  }, [router, session.ready, session.signedIn])
  // Solana has not said yet whether more wallets may be added: the field waits for the answer.
  const checking = session.checkingSeeker
  const full = !checking && session.walletCount >= session.maxWallets
  const fullText = session.maxWallets < MAX_WALLETS ? MESSAGES.one : MESSAGES.full
  // After an address that could not be added the button is "Done" again, so nobody is stuck.
  const typing = !full && !checking && text.trim().length > 0 && message === null

  function add() {
    const result = session.addWallet(text)
    if (result === 'added') {
      setText('')
      setMessage(null)
    } else {
      setMessage(result === 'full' ? fullText : MESSAGES[result])
    }
  }

  function done() {
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }

  return (
    <RecapScreen>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Voice text="your wallets" style={{ marginTop: 40 }} />
        <Fade delay={200} style={styles.titleRow}>
          <Text style={styles.title}>Count them together.</Text>
          <Text style={styles.count}>
            {checking ? session.walletCount : `${session.walletCount} of ${session.maxWallets}`}
          </Text>
        </Fade>

        <ScrollView style={{ marginTop: 18 }} contentContainerStyle={{ gap: 10, paddingBottom: 12 }} keyboardShouldPersistTaps="handled">
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowText}>
                {session.signedIn && session.address ? (session.name ?? shortAddress(session.address)) : 'The wallet you sign in with'}
              </Text>
              <Text style={styles.rowNote}>
                {!session.signedIn || !session.address
                  ? 'not signed in yet'
                  : [session.name ? shortAddress(session.address) : null, 'signed in', session.mainSkipped ? 'trades like a bot, not counted' : null]
                      .filter(Boolean)
                      .join(' · ')}
              </Text>
            </View>
            {session.signedIn ? (
              <Pressable
                accessibilityRole="button"
                hitSlop={10}
                onPress={() => {
                  if (!leaving) return setLeaving(true)
                  setLeaving(false)
                  session.signOut()
                }}
              >
                <Text style={styles.link}>{leaving ? 'Tap again to sign out' : 'Sign out'}</Text>
              </Pressable>
            ) : null}
          </View>

          {session.extraWallets.map((address) => (
            <View key={address} style={styles.row}>
              {address === AppConfig.exampleWallet ? (
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowText}>{shortAddress(address)}</Text>
                  <Text style={styles.rowNote}>example · a random pick from Solana</Text>
                </View>
              ) : (
                <Text style={[styles.rowText, { flex: 1 }]}>{shortAddress(address)}</Text>
              )}
              <Pressable accessibilityRole="button" accessibilityLabel="Remove this wallet" hitSlop={12} onPress={() => session.removeWallet(address)}>
                <CloseIcon />
              </Pressable>
            </View>
          ))}

          {checking ? (
            <View accessibilityLiveRegion="polite" style={[styles.row, styles.inputRow]}>
              <ActivityIndicator color={colors.gold} />
              <Text style={[styles.rowNote, { flex: 1, marginTop: 0 }]}>{CHECKING}</Text>
            </View>
          ) : full ? null : (
            <View style={[styles.row, styles.inputRow]}>
              <TextInput
                value={text}
                onChangeText={(next) => {
                  setText(next)
                  setMessage(null)
                }}
                onSubmitEditing={add}
                placeholder="Paste a wallet address"
                placeholderTextColor={colors.quiet}
                autoCapitalize="none"
                autoCorrect={false}
                spellCheck={false}
                returnKeyType="done"
                style={styles.input}
              />
              <Pressable accessibilityRole="button" disabled={text.trim().length === 0} hitSlop={10} onPress={add}>
                <Text style={[styles.link, text.trim().length === 0 && { opacity: 0.4 }]}>Add</Text>
              </Pressable>
            </View>
          )}
          {message ? <Text style={styles.message}>{message}</Text> : full && session.maxWallets < MAX_WALLETS ? <Text style={styles.hint}>{fullText}</Text> : null}
          <Text style={styles.hint}>Only the wallet you sign in with needs a signature.</Text>
        </ScrollView>

        {/* With an address in the field the button above the keyboard adds it: people tapped
            "Done" there and the address was lost (build 8, Foxy, 14 Dec). */}
        {typing ? <PrimaryButton label="Add wallet" onPress={add} /> : <PrimaryButton label="Done" onPress={done} />}
      </KeyboardAvoidingView>
    </RecapScreen>
  )
}

const styles = StyleSheet.create({
  titleRow: { marginTop: 10, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  title: { fontFamily: fonts.bold, fontSize: 18, letterSpacing: -0.2, color: colors.milk },
  count: { fontFamily: fonts.medium, fontSize: 15, color: colors.muted },
  row: {
    minHeight: 58,
    borderRadius: 29,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 22,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  inputRow: { borderStyle: 'dashed' },
  rowText: { fontFamily: fonts.bold, fontSize: 15, color: colors.milk },
  rowNote: { fontFamily: fonts.regular, fontSize: 12, color: colors.quiet, marginTop: 2 },
  link: { fontFamily: fonts.bold, fontSize: 14, color: colors.gold },
  input: { flex: 1, fontFamily: fonts.medium, fontSize: 15, color: colors.milk, paddingVertical: 0 },
  message: { fontFamily: fonts.medium, fontSize: 13, color: colors.danger, paddingHorizontal: 22 },
  hint: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.quiet, paddingHorizontal: 22, marginTop: 4 },
})
