# Purrfolio Recap, the Android app

Started from the official Solana Mobile template `expo-kit-minimal` (scaffold commit `731c31d`, 9 Dec 2026).

This is the app of [Purrfolio Recap](../README.md): your 2026 on Solana, told as a story. It is written in Expo and React Native and made for the Solana Seeker. It never talks to Coingecko, only to our backend in [`../backend`](../backend).

## What is left from the template

- The Seeker Connect provider, [`components/seeker-wallet-provider.tsx`](components/seeker-wallet-provider.tsx). We added one function to it, `sendPrepared`, which hands the wallet the transaction our backend built for a seal.
- The crypto polyfill, [`polyfill.js`](polyfill.js).
- The providers, [`components/app-providers.tsx`](components/app-providers.tsx), and the app config, [`constants/app-config.ts`](constants/app-config.ts), which now holds Recap's own values.

The template's sample files in `features/account` are still in the repo, but no screen of Recap uses them.

## What is new

All screens were built after the scaffold:

- **The screens** in [`app/`](app): the opener with sign in and an example Recap that needs no wallet, the wallet list, loading, "Not much data" with an example wallet, the story and the goal for 2027.
- **Mittens**, who sniffs through your trades on the loading screen, with music.
- **The story**: first trade, days traded, market mood, a quick guess, most traded token, longest hold, crypto age, 2026 DNA, "you were early" and the picks that still trade. The parts are in [`components/recap`](components/recap).
- **The year card** with your trader type. A screenshot of a story screen opens a clean share card.
- **The seal**: one goal, written to Solana as a memo. The wallet signs it and our backend pays the fee.
- **"Notify me"**: one notification when a slow recap is ready.

## Run it

You need Node 24, Java 17 or newer, the Android SDK (`ANDROID_HOME`) and a phone or emulator with a Solana wallet. Expo Go does not work, because the app has native modules.

```bash
npm install
npx expo run:android
```

The app talks to the hosted backend. The [main README](../README.md#run-it-yourself) shows how to use your own.

## Build a release APK

```bash
npx expo prebuild -p android
(cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a,x86_64)
```

The APK carries arm64-v8a for phones and x86_64 for standard Android emulators (build 12 on). Builds up to 11 were arm64-v8a only.

[`scripts/sign-release.sh`](scripts/sign-release.sh) then signs it with our release key, which is not in this repo.

**A build from a clean clone has no Firebase.** Its config file, `google-services.json`, is kept out of git, so "Notify me" does nothing in such a build. Everything else works. The APK in our GitHub release has it.

## Tests

```bash
npm test             # unit and component tests, no phone needed
npm run lint:check
npx tsc --noEmit
```

[`e2e/`](e2e/README.md) has a test that drives the app on an emulator with a real wallet app.
