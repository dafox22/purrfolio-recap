const { join, sep } = require('node:path')
const { getDefaultConfig } = require('expo/metro-config')

// The story is the app's own code (../mobile). Only what needs a phone is swapped for a web version
// from story/shims. The app itself does not know about it and is not changed.
const WEB = __dirname
const MOBILE = join(WEB, '../mobile')
const SHIMS = join(WEB, 'story/shims')

// Packages.
const PACKAGES = {
  'expo-router': join(WEB, 'story/router.tsx'),
  'react-native-safe-area-context': join(SHIMS, 'safe-area.ts'),
  'expo-screen-capture': join(SHIMS, 'screen-capture.ts'),
  'expo-blur': join(SHIMS, 'blur.tsx'),
  '@react-native-async-storage/async-storage': join(SHIMS, 'async-storage.ts'),
  'react-native-web/dist/exports/Text': join(SHIMS, 'text.tsx'),
  'react-native-web/dist/exports/BackHandler': join(SHIMS, 'back-handler.ts'),
  'react-native-web/dist/exports/PanResponder': join(SHIMS, 'pan-responder.ts'),
  'react-native-web/dist/exports/useWindowDimensions': join(SHIMS, 'window-dimensions.ts'),
}
// Files of the app, without their ending.
const FILES = {
  'components/recap/hero-text': 'hero-text.tsx',
  'components/recap/story-frame': 'story-frame.tsx',
  'components/recap/share-sheet': 'share-sheet.tsx',
  'components/recap/seal-button': 'seal-button.tsx',
  'features/recap/seal': 'seal.ts',
  'features/recap/saved-story': 'saved-story.ts',
  'features/music/music': 'music.ts',
  'features/session/session-provider': 'session.ts',
  'constants/app-config': 'app-config.ts',
  'utils/api': 'api.ts',
  'utils/open-purrfolio': 'open-purrfolio.ts',
}

const config = getDefaultConfig(WEB)
config.watchFolders = [MOBILE]
config.resolver.nodeModulesPaths = [join(MOBILE, 'node_modules')]
config.resolver.resolveRequest = (context, name, platform) => {
  // A shim can build on the original.
  const fromShim = context.originModulePath.startsWith(SHIMS + sep)
  if (!fromShim && Object.hasOwn(PACKAGES, name)) return { type: 'sourceFile', filePath: PACKAGES[name] }
  const found = context.resolveRequest(context, name.startsWith('@/') ? join(MOBILE, name.slice(2)) : name, platform)
  if (found.type !== 'sourceFile' || !found.filePath.startsWith(MOBILE + sep)) return found
  const shim = FILES[found.filePath.slice(MOBILE.length + 1).replaceAll(sep, '/').replace(/\.tsx?$/, '')]
  return shim ? { type: 'sourceFile', filePath: join(SHIMS, shim) } : found
}
module.exports = config
