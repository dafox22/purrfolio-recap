import { AppState } from 'react-native'

// Android 17 (API 37) takes the network away from an app while another app is on top of it, and
// gives it back a moment after it returns (seen on the emulator, 15 Dec: blocked=APP_BACKGROUND).
// Our requests come right there: the wallet signs, hands the answer back, and the app calls the
// backend at once. So a request waits until the app is in front, and one that failed in the first
// moments after the return is sent again (utils/api.ts).

// A state that never turns active must not hold a request for good.
const WAIT_AT_MOST_MS = 10_000
// For this long after the return a request without an answer is put down to the closed network.
const JUST_BACK_MS = 5_000

let backAt = -Infinity
AppState.addEventListener('change', (state) => {
  if (state === 'active') backAt = Date.now()
})

export const justCameBack = () => Date.now() - backAt < JUST_BACK_MS

export function inFront(): Promise<void> {
  if (AppState.currentState !== 'background') return Promise.resolve()
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer)
      listener.remove()
      resolve()
    }
    const timer = setTimeout(done, WAIT_AT_MOST_MS)
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') done()
    })
  })
}
