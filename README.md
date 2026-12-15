# Purrfolio Recap

Your year on Solana, told like a story. Sign in with your wallet on a Solana Seeker and Mittens the cat walks you through your 2026: your first trade, your busiest days, the tokens you kept, your 2026 DNA, the type of trader you were and a card to share. Take a screenshot of any story screen and the app offers a clean share card for it.

Purrfolio Recap is a new app, built from scratch during the hackathon window (from 1 December 2026) for the Superteam Long Tail track "Seeker Mobile Apps with Coingecko Data". It is separate from the existing Purrfolio app.

**Download the APK:** [purrfolio-recap.apk](https://github.com/dafox22/purrfolio-recap/releases/download/v1.0.4/purrfolio-recap.apk), build 14 ([release v1.0.4](https://github.com/dafox22/purrfolio-recap/releases/tag/v1.0.4)). It runs on Android phones (arm64) and on standard Android emulators (x86_64).

**Live demo:** the backend is hosted and running, so the APK works as it is, with no setup. Install it and tap **See an example Recap**: the full story of a real wallet, with no wallet and no sign in ([Try it in 60 seconds](#try-it-in-60-seconds)).

**On a Solana Seeker:** live in the Solana dApp Store as **2026 Recap by Purrfolio**. The store can have an older build than the APK above.

The arm64-only build 11 is still there: [purrfolio-recap.apk](https://github.com/dafox22/purrfolio-recap/releases/download/v1.0.1/purrfolio-recap.apk) ([release v1.0.1](https://github.com/dafox22/purrfolio-recap/releases/tag/v1.0.1)), for a Seeker, other phones or an emulator on an Apple Silicon Mac.

**Where we tested it:** on a Solana Seeker and on an Android emulator on a Mac (Apple Silicon, arm64). We had no Windows PC, so we could not try it on a Windows emulator (x86_64).

**Demo video:** [Purrfolio Recap demo on YouTube](https://youtu.be/P-ROVyq6K0k)

| Days traded | Market mood | 2026 DNA | The year card |
|---|---|---|---|
| <img src="docs/images/days.png" width="200" alt="Story screen: you traded on 182 days, with a heatmap of the year"> | <img src="docs/images/mood.png" width="200" alt="Story screen: 43% of the active days were extreme fear days"> | <img src="docs/images/dna.png" width="200" alt="Story screen: 82% of the trades went to DeFi, month by month"> | <img src="docs/images/card.png" width="200" alt="The year card of a Survivor Picker"> |

Screens from a Solana Seeker, with the recap of the example wallet below.

## Try it in 60 seconds

1. Install the [APK](https://github.com/dafox22/purrfolio-recap/releases/download/v1.0.4/purrfolio-recap.apk) and tap **See an example Recap**. It needs no wallet and no sign in, and shows the full story of `AdcvkciZKEn3KtmVhohqfT5njJ9p3PFTubz1VXpJ8XfB`.
2. For your own recap, sign in with any wallet: the Seeker's own wallet, or the Fake Wallet on an emulator. Then tap **Open my Recap**. The first time takes around 15 seconds. A wallet with thousands of trades can take a minute or more, and then **Notify me** tells you when it is ready.
3. A wallet with no trades in 2026 gets "Not much data". **Try a real example wallet** adds the example wallet to yours, so you can also see the goal and the seal.

The example wallet is a real Solana wallet we picked at random from recent traders, one that traded from January to December. No name is attached to it and its trades are real onchain data. It is not a recommendation. After signing in, a wallet that holds a Seeker Genesis Token can paste other public Solana addresses under "Add more wallets", up to 10 wallets in one recap. Any other wallet gets the recap of the wallet it signed in with. The example wallet does not count.

## What we built during the hackathon

The first commit is from 9 December 2026: the official Solana Mobile template `expo-kit-minimal`, next to our own screen designs, research notes and a first script that reads a wallet's trades. From the template we kept the Seeker Connect provider, the crypto polyfill, the providers and the app config ([details](mobile/README.md)). Everything below is new:

- **The app:** sign in, the wallet list, the loading screen with Mittens, the story, the year card with seven trader types and the share card made from a screenshot.
- **The backend:** reading a year of trades, the recap as a job, one shared cache and stops for the number of Coingecko calls ([details](docs/coingecko-api-usage.md)).
- **The seal:** one goal for 2027 written to Solana, with the fee paid by us.
- **"Notify me":** one notification when a slow recap is ready.
- **The Recap website** with its terms and privacy page: [recap.purrfolioapp.com](https://recap.purrfolioapp.com).

Mittens, the name and the brand come from Purrfolio, which existed before.

## What is in this repo

| Folder | What |
|---|---|
| `mobile/` | The native Android app (Expo, React Native), started from the official Solana Mobile template `expo-kit-minimal`. Wallet sign in through Seeker Connect (Sign In With Solana). |
| `backend/` | A small server (Node, Hono). It is the only thing that talks to Coingecko. It checks the wallet's signature, reads the wallet's trades, and computes the recap as a job the phone polls. It also builds and pays for the transaction that seals a goal on Solana. |
| `docs/` | The screen designs, how the app uses the Coingecko API, and research on the Coingecko endpoints. |

## How Coingecko API is used

All recap data comes from the Coingecko API (onchain endpoints on network `solana`, plus coin data):

| Screen | Coingecko data behind it |
|---|---|
| Intro | the $SOL price chart of the year |
| First trade, days on-chain, most traded, longest hold | wallet trades for the year, in 30 day windows |
| Market mood | the Fear & Greed index, day by day |
| Crypto age, still standing | token facts (`tokens/multi`): symbol, logo, liquidity, volume, the age of the oldest pool; for a listed coin its first Coingecko price (`market_chart`) |
| Your 2026 DNA | Token Info tags and coin categories |
| You were early | the holders chart of a token |
| Your type and the year card | all of the above |

Category lists tell SOL, staked SOL and stablecoins from tokens.

The app shows "Powered by Coingecko" with a link.

**The API key never ships in the app.** The phone only talks to our backend. The key lives in the backend's environment variables and is never committed, logged or printed. Logs carry counts only, never wallet addresses.

Endpoints, calls per recap and how we save them: [docs/coingecko-api-usage.md](docs/coingecko-api-usage.md).

## How Solana Mobile is used

- **Seeker Connect and Mobile Wallet Adapter.** The app connects to the wallet with Solana Mobile's `@solana-mobile/seeker-connect-react-native`. On a Seeker that opens the sheet of the built-in wallet, over Mobile Wallet Adapter. The app never sees a private key.
- **Sign in.** The wallet signs a Sign In With Solana message and the backend checks the signature. Nothing goes onchain.
- **Seeker Genesis Token.** At sign in the backend looks on Solana for a Seeker Genesis Token in the wallet. Seeker owners can put up to 10 wallets into one recap, others only the wallet they sign in with. When Solana does not answer, the app says it is checking and asks again. On a busy day, part of the Coingecko calls is kept for Seeker owners.
- **Seal it onchain.** At the end of the story the user picks one goal for 2027 and can seal it on Solana. The seal is one transaction with one Memo instruction. Its text is `Purrfolio Recap 2026 | goal: <goal>` and the signed in wallet signs it, so anyone can see which wallet made the promise. No $SOL and no token moves, and nothing is approved.
- **The fee is paid by our backend.** The backend builds the transaction with its own fee payer wallet and a fresh blockhash, signs it as fee payer and hands it to the app. The app passes it to the wallet with `signAndSendTransactions`. The wallet adds the user's signature and sends it. The user pays nothing.
- **What the backend signs.** Only a transaction it built itself: memo only, our text, the signed in wallet as the only other signer. The goal passes a strict filter first (letters and a few marks, six words at most, no digits, no links). Only a wallet with a finished recap can seal, and each wallet can seal one goal. The fee payer key lives only in the backend's environment variables, and the backend can spend nothing from that wallet but the fee of a seal.
- **Confirmed before stored.** The backend looks the transaction up on Solana itself and stores the promise (wallet address, year, goal, transaction signature) only when it is confirmed. Next year Purrfolio finds the promise by the wallet and checks the signature onchain.
- **Public and permanent.** A sealed goal is public on Solana and cannot be deleted or replaced. The app says so before the wallet opens. "Just set my goal" keeps the goal on the phone only.
- **RPC.** The backend uses a Solana RPC node for two things: the Seeker Genesis Token check at sign in, and the seal (a fresh blockhash, the fee payer's balance, and whether the transaction landed). All market and wallet data comes from Coingecko.

## Rules we keep

- Real data only. There is no demo or fake data anywhere. A wallet with too little history gets an honest "Not much data" screen.
- Share images show what the story screen shows, and never amounts of money, wallet addresses or names.
- No advice. The cat never tells anyone to buy or sell.

## Run it yourself

You need Node 24, Java 17 or newer (the one inside Android Studio works: point `JAVA_HOME` at it), a Coingecko API key (Analyst plan or higher for the onchain wallet endpoints), the Android SDK (`ANDROID_HOME`) and a phone or emulator with a Solana wallet.

Backend:

```bash
cd backend
npm install
cp .env.example .env.local   # then put your own key into .env.local
npm test
npm run dev
```

Environment variables (`backend/.env.example` describes each one):

| Variable | Local run |
|---|---|
| `COINGECKO_API_KEY` | **Required.** Replace the placeholder with your own key. |
| `SESSION_SECRET` | Optional. Empty: a random one, and sessions end when the backend restarts. |
| `PORT` | Optional. Default `8787`. |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | Optional. Empty: jobs and the cache live in memory. |
| `SOLANA_MAINNET_RPC_URL` | Optional. The Seeker Genesis Token check and the seal. Empty: the public mainnet node. |
| `SEAL_FEE_PAYER_KEY` | Optional. Empty: "Seal it onchain" is off. |
| `FCM_SERVICE_ACCOUNT`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `CRON_SECRET`, `KEEP_BOT_VERDICTS` | Optional, for the hosted backend: push for "Notify me", team alerts, the daily scheduled call, keeping bot verdicts to the end of the year. |

Use only your own keys, and keep `.env.local` out of git.

App (a development build; Expo Go does not work with Mobile Wallet Adapter):

```bash
cd mobile
npm install
npm test   # the app's unit tests
npx expo run:android
```

A build from a clean clone has no Firebase config (`google-services.json` is kept out of git), so "Notify me" does nothing in it. Everything else works, and the APK in our release has it.

The app talks to the hosted backend (Vercel Functions with Supabase for jobs, the cache and the shared Coingecko limit). On a phone connected by USB, forward the bundler port:

```bash
adb reverse tcp:8081 tcp:8081
```

To use a backend on your own machine, put `EXPO_PUBLIC_BACKEND_URL=http://localhost:8787` into `mobile/.env.local` and also run:

```bash
adb reverse tcp:8787 tcp:8787
```

## License

The code in this repo is under the Apache License 2.0, see [LICENSE](LICENSE). Not covered by it: the two audio files in `mobile/assets/music` (see Credits), and Mittens, the Purrfolio name and the art, which stay with Purrfolio or their authors.

## Credits

Data: [Coingecko API](https://www.coingecko.com/en/api). Built on the [Solana Mobile](https://docs.solanamobile.com) stack. Recap's website, terms and privacy: [recap.purrfolioapp.com](https://recap.purrfolioapp.com). Mittens and Purrfolio: [purrfolioapp.com](https://purrfolioapp.com).

Music: the two audio files in `mobile/assets/music` are not covered by the license of this repo and stay with their authors. Loading screen: "Elevator music" by Nassau of Lyrailie. Recap: "Solana summer theme song" by Maurice.
