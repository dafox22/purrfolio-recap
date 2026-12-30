import type { PanResponder as Native, PanResponderCallbacks, PanResponderGestureState } from 'react-native'
import Original from 'react-native-web/dist/exports/PanResponder'
import { screenBox } from '../stage'

// The screens count in their own 390 px. The frame stands somewhere on the page and is scaled, so
// the finger or the mouse is turned into the frame's own places first.
const web = Original as unknown as typeof Native
type Key = keyof PanResponderCallbacks

function inFrame(gesture: PanResponderGestureState): PanResponderGestureState {
  const { left, top, scale } = screenBox()
  return {
    ...gesture,
    x0: (gesture.x0 - left) / scale,
    y0: (gesture.y0 - top) / scale,
    moveX: (gesture.moveX - left) / scale,
    moveY: (gesture.moveY - top) / scale,
    dx: gesture.dx / scale,
    dy: gesture.dy / scale,
  }
}

const PanResponder = {
  create(config: PanResponderCallbacks) {
    const mapped = Object.fromEntries(
      (Object.keys(config) as Key[]).map((key) => [key, (event: never, gesture: PanResponderGestureState) => (config[key] as (e: never, g: PanResponderGestureState) => unknown)(event, inFrame(gesture))]),
    )
    return web.create(mapped as PanResponderCallbacks)
  },
}
export default PanResponder
