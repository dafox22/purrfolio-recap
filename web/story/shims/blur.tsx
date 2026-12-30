import type { ViewStyle } from 'react-native'
import { StyleSheet, View, type ViewProps } from 'react-native'

// The glass of the app (expo-blur) in the browser's own words.
const GLASS = { backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' } as ViewStyle
export const BlurView = ({ style }: ViewProps & Record<string, unknown>) => <View style={StyleSheet.compose(style, GLASS)} />
