# Purrfolio Recap

Your year on Solana, told like a story. Sign in with your wallet on a Solana Seeker and Mittens the cat walks you through your 2026: your first trade, your busiest days, the tokens you kept, your 2026 DNA, the type of trader you were and a card to share. Take a screenshot of any story screen and the app offers a clean share card for it.

Purrfolio Recap is a new app, built from scratch during the hackathon window (from 1 December 2026) for the Superteam Long Tail track "Seeker Mobile Apps with Coingecko Data". It is separate from the existing Purrfolio app.

**Status: work in progress.** What works today and what is next is in [docs/PROGRESS.md](docs/PROGRESS.md).

## What is in this repo

| Folder | What |
|---|---|
| `mobile/` | The native Android app (Expo, React Native), started from the official Solana Mobile template `expo-kit-minimal`. Wallet sign in through Seeker Connect (Sign In With Solana). |
| `backend/` | A small server (Node, Hono). It is the only thing that talks to Coingecko. It checks the wallet's signature, reads the wallet's trades, and computes the recap as a job the phone polls. |
| `docs/` | Design notes, the screen designs, research on the Coingecko endpoints and the progress log. |

## Coingecko data

All recap data comes from the Coingecko API (onchain endpoints on network `solana`, plus coin data):

| Screen | Coingecko data behind it |
|---|---|
| Intro | the $SOL price chart of the year |
| First trade, days on-chain, most traded, longest hold | wallet trades for the year, in 30 day windows |
| Market mood | the Fear & Greed index, day by day |
| Crypto age, still standing | token facts (`tokens/multi`): symbol, logo, liquidity, volume, the age of the oldest pool |
| Your 2026 DNA | Token Info tags and coin categories |
| You were early | the holders chart of a token |
| Your type and the year card | all of the above |

Category lists tell SOL, staked SOL and stablecoins from tokens.

The app shows "Powered by Coingecko" with a link.

**The API key never ships in the app.** The phone only talks to our backend. The key lives in the backend's environment variables and is never committed, logged or printed. Logs carry counts only, never wallet addresses.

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

App (a development build; Expo Go does not work with Mobile Wallet Adapter):

```bash
cd mobile
npm install
npx expo run:android
```

The app talks to the hosted backend (Vercel Functions with Supabase for jobs, the cache and the shared Coingecko limit). On a phone connected by USB, forward the bundler port:

```bash
adb reverse tcp:8081 tcp:8081
```

To use a backend on your own machine, put `EXPO_PUBLIC_BACKEND_URL=http://localhost:8787` into `mobile/.env.local` and also run:

```bash
adb reverse tcp:8787 tcp:8787
```

## Credits

Data: [Coingecko API](https://www.coingecko.com/en/api). Built on the [Solana Mobile](https://docs.solanamobile.com) stack. Mittens and Purrfolio: [purrfolioapp.com](https://purrfolioapp.com).

Music: the two audio files in `mobile/assets/music` are not covered by the license of this repo and stay with their authors. Loading screen: "Elevator music" by Nassau of Lyrailie. Recap: "Solana summer theme song" by Maurice.
