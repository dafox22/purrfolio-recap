import { setShot } from '../stage'

// A browser does not tell a page about a screenshot. The part that would listen for one has a
// share card, so the Save button shows, and a click on it is the "screenshot".
export function addScreenshotListener(action: () => void) {
  setShot(action)
  return { remove: () => setShot(null) }
}
