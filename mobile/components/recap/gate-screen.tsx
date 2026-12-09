import { useRouter } from 'expo-router'
import { StyleSheet, Text } from 'react-native'
import { PlusIcon, PrimaryButton } from '@/components/recap/buttons'
import { HeroText } from '@/components/recap/hero-text'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { RecapScreen, useScale } from '@/components/recap/screen'
import { colors, fonts } from '@/constants/theme'

// The screens that say "no recap" (board F02_Empty and the bot screen in the same style):
// a gold serif line, a big statement with a gold ending, a small text and "Add more wallets".

export function GateScreen({ voice, title, titleGold, text, heroSize = 74 }: { voice: string; title: string; titleGold: string; text: string; heroSize?: number }) {
  const router = useRouter()
  const scale = useScale()
  return (
    <RecapScreen>
      <Voice text={voice} style={{ marginTop: 64 }} />
      <Rise delay={350} style={{ marginTop: 14, marginLeft: -3 }}>
        <HeroText size={heroSize * scale} leading={0.9} parts={[{ text: `${title} ` }, { text: titleGold, color: colors.gold }]} />
      </Rise>
      <Fade delay={700} style={{ marginTop: 26 }}>
        <Text style={styles.text}>{text}</Text>
      </Fade>
      <Fade style={{ marginTop: 'auto' }}>
        <PrimaryButton label="Add more wallets" icon={<PlusIcon color={colors.ink} />} onPress={() => router.replace('/wallets')} />
      </Fade>
    </RecapScreen>
  )
}

const styles = StyleSheet.create({
  text: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 22.4, color: colors.milk },
})
