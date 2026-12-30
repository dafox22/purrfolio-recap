import { WIDTH, HEIGHT } from '../stage'

// The frame on the page has no camera hole and no system bars.
const NONE = { top: 0, bottom: 0, left: 0, right: 0 }
export const useSafeAreaInsets = () => NONE
export const useSafeAreaFrame = () => ({ x: 0, y: 0, width: WIDTH, height: HEIGHT })
