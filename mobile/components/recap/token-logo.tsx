import { Image } from 'expo-image'
import { useState } from 'react'
import { type StyleProp, StyleSheet, Text, type TextStyle, View } from 'react-native'

// A round token logo from Coingecko. The first letter of the ticker stands in while the logo
// loads, and stays when the token has no logo or the picture does not load.
export function TokenLogo({ symbol, image, size, backgroundColor, letterStyle }: { symbol: string; image: string | null | undefined; size: number; backgroundColor: string; letterStyle: StyleProp<TextStyle> }) {
  const [failed, setFailed] = useState(false)
  return (
    <View style={[styles.disc, { width: size, height: size, borderRadius: size / 2, backgroundColor }]}>
      <Text style={letterStyle}>{symbol.slice(0, 1).toUpperCase()}</Text>
      {image && !failed ? (
        <Image source={{ uri: image }} style={[StyleSheet.absoluteFill, { backgroundColor }]} contentFit="cover" transition={200} onError={() => setFailed(true)} />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  disc: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
})
