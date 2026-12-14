import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import { api } from '@/utils/api'

// "Notify me" on the slow and the waiting screen (build 9, Foxy, 14 Dec): one notification when
// this recap is ready, sent by our server through Firebase (backend/src/push.ts). The permission
// is asked only after a tap on the button, never at start. The push token goes only to our
// server, signed in, for this one job; the server drops it after the notification or a day.
// A tap on the notification opens the app, which reads the recap signed in, as always: nothing
// in the notification is taken as true.

// on: the server will tell this phone. denied: the user said no (or turned them off before).
// failed: anything else; the screen then says nothing more than before.
export type NotifyResult = 'on' | 'denied' | 'failed'

export const PUSH_CHANNEL = 'recap'
// Firebase answers within seconds; a phone without it must not leave the button spinning.
const TOKEN_TIMEOUT_MS = 15_000

function within<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms)
    work.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

export async function notifyWhenReady(session: string, jobId: string): Promise<NotifyResult> {
  if (Platform.OS !== 'android') return 'failed'
  try {
    // The channel first: Android shows the notification in it (the server names it).
    await Notifications.setNotificationChannelAsync(PUSH_CHANNEL, {
      name: 'Your Recap',
      importance: Notifications.AndroidImportance.HIGH,
    })
    const now = await Notifications.getPermissionsAsync()
    const answer = now.granted || !now.canAskAgain ? now : await Notifications.requestPermissionsAsync()
    if (!answer.granted) return 'denied'
    const device = await within(Notifications.getDevicePushTokenAsync(), TOKEN_TIMEOUT_MS)
    if (typeof device.data !== 'string') return 'failed'
    const { push } = await api.registerPush(session, jobId, device.data)
    // done: the recap ended meanwhile, and the screen shows it at its next poll.
    return push === 'off' ? 'failed' : 'on'
  } catch {
    return 'failed'
  }
}
