import { cubicBezier } from 'react-native-reanimated'

// The night edition palette from the design boards.
export const colors = {
  ink: '#16131D',
  milk: '#FFF8E7',
  gold: '#FFC857',
  silver: '#C3CAD6',
  violet: '#7B5CD6',
  muted: '#C9C1D2',
  quiet: '#9A93A6',
  line: 'rgba(255,248,231,0.5)',
  danger: '#FF8A7A',
}

// Font family names as loaded in app/_layout.tsx.
export const fonts = {
  regular: 'InterTight_400Regular',
  medium: 'InterTight_500Medium',
  bold: 'InterTight_800ExtraBold',
  black: 'InterTight_900Black',
  blackItalic: 'InterTight_900Black_Italic',
  serif: 'InstrumentSerif_400Regular_Italic',
}

// The boards are drawn 390 wide.
export const DESIGN_WIDTH = 390

// The easing every board uses for things that move in.
export const easeOut = cubicBezier(0.2, 0.8, 0.2, 1)
