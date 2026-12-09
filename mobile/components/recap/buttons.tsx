import { ReactNode } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { colors, fonts } from '@/constants/theme'

export function PlusIcon({ size = 16, color = colors.milk }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round">
      <Path d="M12 5v14M5 12h14" />
    </Svg>
  )
}

export function WalletIcon({ size = 20, color = colors.ink }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M20 12V8H6a2 2 0 0 1 0-4h12v4" />
      <Path d="M4 6v12a2 2 0 0 0 2 2h14v-4" />
      <Path d="M18 12a2 2 0 0 0 0 4h4v-4z" />
    </Svg>
  )
}

export function CloseIcon({ size = 16, color = colors.muted }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round">
      <Path d="M6 6l12 12M18 6L6 18" />
    </Svg>
  )
}

export function ArrowIcon({ size = 16, color = colors.ink, down = false }: { size?: number; color?: string; down?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round">
      <Path d={down ? 'M12 5v14M6 13l6 6 6-6' : 'M5 12h14M13 6l6 6-6 6'} />
    </Svg>
  )
}

interface ButtonProps {
  label: string
  onPress: () => void
  icon?: ReactNode
  // An icon after the label, like the arrow of Start.
  iconAfter?: ReactNode
  busy?: boolean
  disabled?: boolean
}

// The milk pill: the one main action of a screen.
export function PrimaryButton({ label, onPress, icon, iconAfter, busy, disabled }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy, disabled }}
      disabled={busy || disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.primary, (pressed || busy || disabled) && { opacity: 0.75 }]}
    >
      {busy ? <ActivityIndicator color={colors.ink} /> : icon}
      <Text style={styles.primaryText}>{label}</Text>
      {iconAfter}
    </Pressable>
  )
}

// The outline pill with an optional quiet note on the right, like "1 of 10".
export function OutlineButton({ label, onPress, icon, note, disabled }: ButtonProps & { note?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.outline, !note && { justifyContent: 'center' }, (pressed || disabled) && { opacity: 0.6 }]}
    >
      <View style={styles.row}>
        {icon}
        <Text style={styles.outlineText}>{label}</Text>
      </View>
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  primary: {
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.milk,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  primaryText: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
  outline: {
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  outlineText: { fontFamily: fonts.bold, fontSize: 15, color: colors.milk },
  note: { fontFamily: fonts.medium, fontSize: 15, color: colors.muted },
})
