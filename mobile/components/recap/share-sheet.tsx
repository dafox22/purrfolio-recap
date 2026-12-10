import * as Clipboard from 'expo-clipboard'
import { Asset } from 'expo-media-library'
import * as Sharing from 'expo-sharing'
import { ComponentRef, ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { Modal, PanResponder, PixelRatio, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Share, { Social } from 'react-native-share'
import Svg, { Circle, Path } from 'react-native-svg'
import { captureRef } from 'react-native-view-shot'
import { AppConfig } from '@/constants/app-config'
import { colors, easeOut, fonts } from '@/constants/theme'
import { SHARE_HEIGHT, SHARE_WIDTH, ShareCard, ShareSpec } from '@/features/share/share-card'
import type { Story } from '@/utils/api'

// The share sheet (build notes, section 1, board F02_Share). It opens when the user takes a
// screenshot of a story part: a white flash, the screen dims, the sheet slides up with the share
// card of that part and one row of targets: Save, X, Telegram, Copy link, More.
// The image that is shared is the app's own card at 1080 x 1920, never the raw screenshot.

const IMAGE_WIDTH = 1080
const IMAGE_HEIGHT = 1920
const DONE_MS = 1800

type Target = 'save' | 'x' | 'telegram' | 'link' | 'more'

const flashFrames = { '0%': { opacity: 0 }, '30%': { opacity: 0.85 }, '100%': { opacity: 0 } }
const fadeFrames = { from: { opacity: 0 }, to: { opacity: 1 } }

function Icon({ children }: { children: ReactNode }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={colors.milk} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </Svg>
  )
}

const ICONS: Record<Target, ReactNode> = {
  save: (
    <Icon>
      <Path d="M12 4v11" />
      <Path d="m7 11 5 5 5-5" />
      <Path d="M5 20h14" />
    </Icon>
  ),
  x: (
    <Icon>
      <Path d="M5 4l14 16M19 4L5 20" />
    </Icon>
  ),
  telegram: (
    <Icon>
      <Path d="M21 4 3 11l6 2.5L21 4z" />
      <Path d="M9 13.5V19l3-3.2" />
      <Path d="m9 13.5 9 5.5 3-15" />
    </Icon>
  ),
  link: (
    <Icon>
      <Path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
      <Path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </Icon>
  ),
  more: (
    <Icon>
      <Circle cx={5.5} cy={12} r={1.2} />
      <Circle cx={12} cy={12} r={1.2} />
      <Circle cx={18.5} cy={12} r={1.2} />
    </Icon>
  ),
}

const PACKAGES = { [Social.Twitter]: 'com.twitter.android', [Social.Telegram]: 'org.telegram.messenger' }

const TARGETS: { key: Target; label: string; done?: string }[] = [
  { key: 'save', label: 'Save', done: 'Saved' },
  { key: 'x', label: 'X' },
  { key: 'telegram', label: 'Telegram' },
  { key: 'link', label: 'Copy link', done: 'Copied' },
  { key: 'more', label: 'More' },
]

interface ShareSheetProps {
  spec: ShareSpec
  story: Story
  goal: string | null
  onClose: () => void
}

export function ShareSheet({ spec, story, goal, onClose }: ShareSheetProps) {
  const still = useReducedMotion()
  const insets = useSafeAreaInsets()
  const window = useWindowDimensions()
  const full = useRef<ComponentRef<typeof View>>(null)
  const image = useRef<Promise<string> | null>(null)
  const [done, setDone] = useState<Target | null>(null)
  // The target whose share did not go through. Its label says so for a moment.
  const [problem, setProblem] = useState<Target | null>(null)

  useEffect(() => {
    if (!done && !problem) return
    const timer = setTimeout(() => {
      setDone(null)
      setProblem(null)
    }, DONE_MS)
    return () => clearTimeout(timer)
  }, [done, problem])

  // The card is drawn once more out of sight at the size of the image, and captured on the first
  // tap on a target.
  const picture = () => {
    if (!image.current) {
      const made = captureRef(full, { format: 'png', quality: 1, result: 'tmpfile', fileName: 'purrfolio-recap', width: IMAGE_WIDTH, height: IMAGE_HEIGHT })
      image.current = made
      // An image that could not be made is not kept: the next tap makes it again.
      made.catch(() => {
        if (image.current === made) image.current = null
      })
    }
    return image.current
  }
  // The Android share menu: also the way out when a target is not there.
  const menu = async () => Sharing.shareAsync(await picture(), { mimeType: 'image/png', dialogTitle: 'Share my Recap' })
  const to = async (social: Social.Twitter | Social.Telegram) => {
    // Without the app the share library would open the store: the share menu is the way out.
    const installed = await Share.isPackageInstalled(PACKAGES[social])
      .then((answer) => answer.isInstalled)
      .catch(() => false)
    if (!installed) return menu()
    try {
      await Share.shareSingle({ social, url: await picture(), type: 'image/png' })
    } catch {
      await menu()
    }
  }
  const act = async (target: Target) => {
    setProblem(null)
    try {
      if (target === 'save') {
        await Asset.create(await picture())
        setDone('save')
      } else if (target === 'x') await to(Social.Twitter)
      else if (target === 'telegram') await to(Social.Telegram)
      else if (target === 'link') {
        await Clipboard.setStringAsync(AppConfig.shareLink)
        setDone('link')
      } else await menu()
    } catch {
      // Saving needs a permission before Android 11: the share menu can save there.
      const saved = target === 'save' && (await menu().then(() => true, () => false))
      if (!saved) setProblem(target)
    }
  }

  const drag = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderRelease: (_, move) => {
          if (move.dy > 50 && move.dy > Math.abs(move.dx)) onClose()
        },
      }),
    [onClose],
  )

  const sheetFrames = { from: { transform: [{ translateY: window.height * 0.9 }] }, to: { transform: [{ translateY: 0 }] } }
  return (
    <Modal transparent visible statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      <View style={styles.offscreen} pointerEvents="none">
        <View ref={full} collapsable={false}>
          <ShareCard spec={spec} story={story} goal={goal} unit={IMAGE_WIDTH / PixelRatio.get() / SHARE_WIDTH} id="shareFull" />
        </View>
      </View>
      <Animated.View style={[styles.dim, !still && { animationName: fadeFrames, animationDuration: '300ms', animationDelay: '350ms', animationTimingFunction: 'ease-out', animationFillMode: 'both' }]}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} />
      </Animated.View>
      {still ? null : <Animated.View pointerEvents="none" style={[styles.flash, { animationName: flashFrames, animationDuration: '350ms', animationDelay: '100ms', animationTimingFunction: 'ease-out', animationFillMode: 'both' }]} />}
      <Animated.View
        accessibilityViewIsModal
        accessibilityLabel="Share this story"
        style={[styles.sheet, { bottom: 8 + insets.bottom }, !still && { animationName: sheetFrames, animationDuration: '500ms', animationDelay: '450ms', animationTimingFunction: easeOut, animationFillMode: 'both' }]}
      >
        {/* A drag down on the grabber or the card closes the sheet. */}
        <View {...drag.panHandlers}>
          <View style={styles.grabberArea}>
            <View style={styles.grabber} />
          </View>
          <View style={styles.preview}>
            <ShareCard spec={spec} story={story} goal={goal} unit={1} id="sharePreview" />
          </View>
        </View>
        <View style={styles.rule} />
        <View style={styles.targets}>
          {TARGETS.map((target) => (
            <Pressable key={target.key} accessibilityRole="button" onPress={() => act(target.key)} style={({ pressed }) => [styles.target, pressed && { opacity: 0.6 }]}>
              <View style={[styles.circle, done === target.key && { backgroundColor: 'rgba(255,200,87,0.3)' }]}>{ICONS[target.key]}</View>
              <Text style={styles.targetText}>{problem === target.key ? 'Try again' : done === target.key && target.done ? target.done : target.label}</Text>
            </Pressable>
          ))}
        </View>
      </Animated.View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  offscreen: { position: 'absolute', left: -10000, top: 0 },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(8,6,12,0.62)' },
  flash: { ...StyleSheet.absoluteFill, backgroundColor: '#FFFFFF', opacity: 0 },
  sheet: { position: 'absolute', left: 8, right: 8, paddingHorizontal: 16, paddingBottom: 22, borderRadius: 34, backgroundColor: '#221C2E', borderWidth: 1, borderColor: 'rgba(255,248,231,0.14)', boxShadow: '0 -20px 60px rgba(0,0,0,0.5)' },
  grabberArea: { paddingTop: 10, paddingBottom: 16, alignItems: 'center' },
  grabber: { width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,248,231,0.4)' },
  preview: { width: SHARE_WIDTH, height: SHARE_HEIGHT, alignSelf: 'center', borderRadius: 22, overflow: 'hidden' },
  rule: { height: 1, backgroundColor: 'rgba(255,248,231,0.14)', marginTop: 18, marginHorizontal: -16 },
  targets: { flexDirection: 'row', marginTop: 18 },
  target: { flex: 1, alignItems: 'center', gap: 8 },
  circle: { width: 54, height: 54, borderRadius: 27, backgroundColor: 'rgba(255,248,231,0.12)', alignItems: 'center', justifyContent: 'center' },
  targetText: { fontFamily: fonts.bold, fontSize: 11, color: colors.milk },
})
