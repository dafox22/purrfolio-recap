import { InstrumentSerif_400Regular_Italic } from '@expo-google-fonts/instrument-serif'
import {
  InterTight_400Regular,
  InterTight_500Medium,
  InterTight_800ExtraBold,
  InterTight_900Black,
  InterTight_900Black_Italic,
  useFonts,
} from '@expo-google-fonts/inter-tight'
import { BlurTargetView } from 'expo-blur'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { ComponentRef, useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { MusicRecord } from '@/components/recap/music-record'
import { Backdrop, GroundContext } from '@/components/recap/screen'
import { colors } from '@/constants/theme'
import { SessionProvider } from '@/features/session/session-provider'

// The splash mark stays until the fonts are in, then fades over the bare ground. The first
// screen is drawn only when the mark is gone: before, the mark faded on top of the big 2026.
const SPLASH_FADE_MS = 220
SplashScreen.preventAutoHideAsync().catch(() => {})
SplashScreen.setOptions({ duration: SPLASH_FADE_MS, fade: true })

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    InterTight_400Regular,
    InterTight_500Medium,
    InterTight_800ExtraBold,
    InterTight_900Black,
    InterTight_900Black_Italic,
    InstrumentSerif_400Regular_Italic,
  })
  const [splashGone, setSplashGone] = useState(false)
  // The ground, as the view that the glass of the next arrow blurs.
  const ground = useRef<ComponentRef<typeof View>>(null)
  useEffect(() => {
    if (!fontsLoaded) return
    SplashScreen.hide()
    const timer = setTimeout(() => setSplashGone(true), SPLASH_FADE_MS + 60)
    return () => clearTimeout(timer)
  }, [fontsLoaded])
  // Nothing is drawn in a fallback font: the ink ground shows until the fonts are in.
  if (!fontsLoaded) return <View style={{ flex: 1, backgroundColor: colors.ink }} />
  return (
    <AppProviders>
      <SessionProvider>
        {/* One ground for all screens. The screens are see-through, so only their content fades. */}
        <View style={{ flex: 1, backgroundColor: colors.ink, overflow: 'hidden' }}>
          <BlurTargetView ref={ground} style={[StyleSheet.absoluteFill, { backgroundColor: colors.ink, overflow: 'hidden' }]}>
            <Backdrop />
          </BlurTargetView>
          <GroundContext value={ground}>
            {splashGone ? <Stack screenOptions={{ headerShown: false, animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }} /> : null}
          </GroundContext>
          {/* The music and its record, above all screens. */}
          <MusicRecord />
        </View>
        <StatusBar style="light" />
      </SessionProvider>
    </AppProviders>
  )
}
