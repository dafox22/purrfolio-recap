import { useRouter } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { CloseIcon, PrimaryButton } from '@/components/recap/buttons'
import { Fade, Voice } from '@/components/recap/motion'
import { RecapScreen } from '@/components/recap/screen'
import { AppConfig } from '@/constants/app-config'
import { colors, fonts } from '@/constants/theme'
import { MAX_WALLETS, shortAddress, useSession } from '@/features/session/session-provider'

// The wallet list behind "Add more wallets". There is no board for it: built in the opener's style.
// Extra wallets are pasted addresses. Only the wallet you sign in with needs a signature.

const MESSAGES = {
  invalid: 'That does not look like a Solana wallet address.',
  repeated: 'That wallet is already on the list.',
  full: 'Ten wallets is the limit.',
}

export default function Wallets() {
  const router = useRouter()
  const session = useSession()
  const [text, setText] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const full = session.walletCount >= MAX_WALLETS

  function add() {
    const result = session.addWallet(text)
    if (result === 'added') {
      setText('')
      setMessage(null)
    } else {
      setMessage(MESSAGES[result])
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
            {session.walletCount} of {MAX_WALLETS}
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
              <Pressable accessibilityRole="button" hitSlop={10} onPress={() => session.signOut()}>
                <Text style={styles.link}>Sign out</Text>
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

          {full ? null : (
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
          {message ? <Text style={styles.message}>{message}</Text> : null}
          <Text style={styles.hint}>
            Trades of all wallets are counted together. Only the wallet you sign in with needs a signature.
          </Text>
        </ScrollView>

        <PrimaryButton label="Done" onPress={done} />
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
