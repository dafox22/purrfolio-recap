import * as IntentLauncher from 'expo-intent-launcher'
import { Linking } from 'react-native'
import { AppConfig } from '@/constants/app-config'

// "Open Purrfolio": the app when it is installed, otherwise its page in the Solana dApp Store.
export async function openPurrfolio() {
  try {
    IntentLauncher.openApplication(AppConfig.purrfolio.packageName)
  } catch {
    await Linking.openURL(AppConfig.purrfolio.storeUrl).catch(() => {})
  }
}
