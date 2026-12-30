import { Linking, StyleSheet, Text } from 'react-native'
import { OutlineButton, PrimaryButton } from '@/components/recap/buttons'
import { HeroText } from '@/components/recap/hero-text'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { RecapScreen } from '@/components/recap/screen'
import { colors, fonts } from '@/constants/theme'
import { shortDay } from '@/features/recap/story-texts'
import { useLocalSearchParams } from '../router'
import { useVisit } from '../visit'

// "Not much data" and the bot screen of the app (mobile/app/no-data.tsx, bot.tsx), with the two
// ways on that the website has: another wallet, or the sample.
export function Nothing() {
  const { why, readAt } = useLocalSearchParams<{ why: string; readAt?: string }>()
  const { onChange, onSample } = useVisit()
  const bot = why === 'bot'
  const until = readAt ? ` Counted until ${shortDay(Number(readAt))}.` : ''
  return (
    <RecapScreen>
      <Voice text={bot ? 'beep boop' : 'a quiet year so far'} style={{ marginTop: 64 }} />
      <Rise delay={350} style={{ marginTop: 14, marginLeft: -3 }}>
        <HeroText size={74} leading={0.9} parts={[{ text: bot ? 'This wallet trades ' : 'Not much data for ' }, { text: bot ? 'like a bot.' : 'this wallet.', color: colors.gold }]} />
      </Rise>
      <Fade delay={700} style={{ marginTop: 26 }}>
        <Text style={styles.text}>{bot ? 'Mittens only sniffs humans. Try another wallet.' : `A recap needs 10 trades of $5+ on 5 days in 2026.${until}\n\nTry another wallet or a sample one.`}</Text>
        {bot ? (
          <Text style={styles.note}>
            Think this is a mistake? Tell us on X:{' '}
            <Text accessibilityRole="link" style={styles.link} onPress={() => Linking.openURL('https://x.com/purrfolioapp')}>
              @purrfolioapp
            </Text>
          </Text>
        ) : null}
      </Fade>
      <Fade style={{ marginTop: 'auto', gap: 10 }}>
        <PrimaryButton label="Try another wallet" onPress={onChange} />
        <OutlineButton label="Try a sample wallet" onPress={onSample} />
        <Text style={[styles.note, { marginTop: 0, textAlign: 'center' }]}>The sample is a random real wallet. Not advice.</Text>
      </Fade>
    </RecapScreen>
  )
}

const styles = StyleSheet.create({
  text: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 22.4, color: colors.milk },
  note: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.muted, marginTop: 14 },
  link: { fontFamily: fonts.bold, color: colors.gold },
})
