// Android only lets an app see other apps it names in its manifest. The recap needs to know
// three: Purrfolio ("Open Purrfolio" on the last slide), X and Telegram (the share sheet).
const { withAndroidManifest } = require('expo/config-plugins')

const PACKAGES = ['app.purrfolio.native', 'com.twitter.android', 'org.telegram.messenger']

module.exports = function withAppQueries(config) {
  return withAndroidManifest(config, (result) => {
    const manifest = result.modResults.manifest
    const queries = manifest.queries ?? (manifest.queries = [{}])
    const first = queries[0]
    const named = new Set((first.package ?? []).map((item) => item.$['android:name']))
    first.package = [...(first.package ?? []), ...PACKAGES.filter((name) => !named.has(name)).map((name) => ({ $: { 'android:name': name } }))]
    return result
  })
}
