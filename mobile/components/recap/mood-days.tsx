import { View } from 'react-native'
import { MoodDaysGauge, MOODS, topMood, toPercents } from '@/components/recap/mood-gauge'
import { Fade, Rise, Voice } from '@/components/recap/motion'
import { useScale } from '@/components/recap/screen'
import { BigText, SerifLine, useCountUp, WarmLine } from '@/components/recap/story-bits'
import { DESIGN_WIDTH } from '@/constants/theme'

// Story screen 2, part 2 (board F02_Mood): in which market mood the wallets were active most,
// by the Coingecko Fear & Greed index of every active day.

const CONTENT_WIDTH = DESIGN_WIDTH - 48

// The screen counts active days (buys and sells), so the fear line says "show up", not "buy". It
// says nothing about courage: the screen does not compare the wallet with the market (14 Dec).
const WARM = ['Fear did not keep you away.', 'Fear did not keep you away.', 'No drama needed.', 'You like a good party.', 'You like a good party.']

export function MoodDays({ counts }: { counts: number[] }) {
  const scale = useScale()
  const width = CONTENT_WIDTH * scale
  const top = topMood(counts)
  const percent = toPercents(counts)[top]
  const shown = useCountUp(percent)
  return (
    <>
      <Voice text={`you traded most on ${MOODS[top].word.toLowerCase()} days`} size={27} delay={100} style={{ marginTop: 34 }} />
      <View style={{ height: 180 * scale, marginTop: 8 }}>
        <Rise delay={250} style={{ marginLeft: -8 }}>
          <BigText text={String(shown)} fitText={String(percent)} tail="%" tailRatio={110 / 214} label={`${percent} percent`} size={214 * scale} width={width + 8} />
        </Rise>
      </View>
      <SerifLine text="of your active days" size={44 * scale} style={{ marginTop: 22, maxWidth: 200 * scale }} />
      <WarmLine text={WARM[top]} />
      <Fade delay={350} style={{ marginTop: 'auto' }}>
        <MoodDaysGauge counts={counts} width={width} />
      </Fade>
    </>
  )
}
