// Firebase makes a push token and talks to Google on every start unless this is off. Off, the
// token is made only after a tap on "Notify me" (getDevicePushTokenAsync). FCM getToken() does
// not need auto init (firebase-messaging 25.0.1, read in the bytecode). V1 of the notifications
// security check, build 10 (Foxy, 14 Dec).
const { withAndroidManifest } = require('expo/config-plugins')

const NAME = 'firebase_messaging_auto_init_enabled'

module.exports = function withFcmAutoInitOff(config) {
  return withAndroidManifest(config, (result) => {
    const application = result.modResults.manifest.application?.[0]
    if (!application) return result
    const others = (application['meta-data'] ?? []).filter((item) => item.$['android:name'] !== NAME)
    application['meta-data'] = [{ $: { 'android:name': NAME, 'android:value': 'false' } }, ...others]
    return result
  })
}
