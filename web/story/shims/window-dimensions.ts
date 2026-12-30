import { HEIGHT, WIDTH } from '../stage'

// The "window" of the app's screens is the phone frame, always at the size of the design. The shell
// scales the whole frame to the real window.
const SIZE = { width: WIDTH, height: HEIGHT, scale: 1, fontScale: 1 }
export default function useWindowDimensions() {
  return SIZE
}
