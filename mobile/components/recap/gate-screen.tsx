import { useRouter } from 'expo-router'
import { PropsWithChildren, ReactNode } from 'react'
import { StyleSheet, Text } from 'react-native'
import { OutlineButton, PlusIcon, PrimaryButton } from '@/components/recap/buttons'
import { HeroText } from '@/components/recap/hero-text'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { RecapScreen, useScale } from '@/components/recap/screen'
import { colors, fonts } from '@/constants/theme'

// The screens that say "no recap" (board F02_Empty and the bot screen in the same style):
// a gold serif line, a big statement with a gold ending, a small text and "Add more wallets".
// `footnote`: one small line under the buttons, so nothing stands between them (build 8, Foxy).

export function GateScreen({
  voice,
  title,
  titleGold,
  text,
  heroSize = 74,
  children,
  actions,
  footnote,
}: PropsWithChildren<{ voice: string; title: string; titleGold: string; text?: string; heroSize?: number; actions?: ReactNode; footnote?: string }>) {
  const router = useRouter()
  const scale = useScale()
  return (
    <RecapScreen>
      <Voice text={voice} style={{ marginTop: 64 }} />
      <Rise delay={350} style={{ marginTop: 14, marginLeft: -3 }}>
        <HeroText size={heroSize * scale} leading={0.9} parts={[{ text: `${title} ` }, { text: titleGold, color: colors.gold }]} />
      </Rise>
      <Fade delay={700} style={{ marginTop: 26 }}>
        {text ? <Text style={gateStyles.text}>{text}</Text> : null}
        {children}
      </Fade>
      <Fade style={{ marginTop: 'auto', gap: 10 }}>
        {actions}
        <AddWalletsButton primary={!actions} onPress={() => router.replace('/wallets')} />
        {footnote ? <Text style={[gateStyles.note, { marginTop: 0, textAlign: 'center' }]}>{footnote}</Text> : null}
      </Fade>
    </RecapScreen>
  )
}

function AddWalletsButton({ primary, onPress }: { primary: boolean; onPress: () => void }) {
  return primary ? (
    <PrimaryButton label="Add more wallets" icon={<PlusIcon color={colors.ink} />} onPress={onPress} />
  ) : (
    <OutlineButton label="Add more wallets" icon={<PlusIcon />} onPress={onPress} />
  )
}

export const gateStyles = StyleSheet.create({
  text: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 22.4, color: colors.milk },
  strong: { fontFamily: fonts.bold, fontSize: 18, color: colors.milk, marginBottom: 6 },
  note: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.muted, marginTop: 14 },
  link: { fontFamily: fonts.bold, color: colors.gold },
})
