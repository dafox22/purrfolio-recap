import { InstrumentSerif_400Regular_Italic } from '@expo-google-fonts/instrument-serif'
import {
  InterTight_400Regular,
  InterTight_500Medium,
  InterTight_800ExtraBold,
  InterTight_900Black,
  InterTight_900Black_Italic,
  useFonts,
} from '@expo-google-fonts/inter-tight'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { View } from 'react-native'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { colors } from '@/constants/theme'
import { SessionProvider } from '@/features/session/session-provider'

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    InterTight_400Regular,
    InterTight_500Medium,
    InterTight_800ExtraBold,
    InterTight_900Black,
    InterTight_900Black_Italic,
    InstrumentSerif_400Regular_Italic,
  })
  // Nothing is drawn in a fallback font: the ink ground shows until the fonts are in.
  if (!fontsLoaded) return <View style={{ flex: 1, backgroundColor: colors.ink }} />
  return (
    <AppProviders>
      <SessionProvider>
        <Stack screenOptions={{ headerShown: false, animation: 'fade', contentStyle: { backgroundColor: colors.ink } }} />
        <StatusBar style="light" />
      </SessionProvider>
    </AppProviders>
  )
}
