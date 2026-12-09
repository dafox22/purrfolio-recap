# Purrfolio Recap

Your year on Solana, told like a story. Sign in with your wallet on a Solana Seeker and Mittens the cat walks you through your 2026: your first trade, your busiest days, the tokens you kept, your 2026 DNA and a card to share.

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

- wallet trades for the year, in 30 day windows
- token facts (`tokens/multi`): symbol, liquidity, volume, pool age
- category lists to tell SOL, staked SOL and stablecoins from tokens
- the $SOL price chart of the year for the intro

The app shows "Powered by Coingecko" with a link.

**The API key never ships in the app.** The phone only talks to our backend. The key lives in the backend's environment variables and is never committed, logged or printed. Logs carry counts only, never wallet addresses.

## Rules we keep

- Real data only. There is no demo or fake data anywhere. A wallet with too little history gets an honest "Not much data" screen.
- Share images never show amounts, wallet addresses, names or percentages.
- No advice. The cat never tells anyone to buy or sell.

## Run it yourself

You need Node 24, a Coingecko API key (Analyst plan or higher for the onchain wallet endpoints), the Android SDK and a phone or emulator with a Solana wallet.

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
