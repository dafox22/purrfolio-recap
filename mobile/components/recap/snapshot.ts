import { createContext, useContext } from 'react'
import { useReducedMotion } from 'react-native-reanimated'

// A story part can be drawn a second time as a picture: the share image (see
// features/share/share-card.tsx). Inside a snapshot a part shows its end state at once, like
// with reduced motion, and is laid out on the 390 wide board whatever the phone is.
export const SnapshotContext = createContext(false)

export const useSnapshot = () => useContext(SnapshotContext)

// True when nothing may move: the phone asks for reduced motion, or this is a snapshot.
// The story parts use this in place of useReducedMotion.
export function useStill() {
  const reduced = useReducedMotion()
  return useContext(SnapshotContext) || reduced
}

// The gold line of a part speaks to the user ("you kept coming back to"). On the share image
// the user speaks ("I kept coming back to").
export const inMyVoice = (text: string) => text.replace(/\byour\b/g, 'my').replace(/\byou\b/g, 'I')
