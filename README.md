# Purrfolio Recap

Your year on Solana, told like a story. Sign in with your wallet on a Solana Seeker and Mittens the cat walks you through your 2026: your first trade, your busiest days, the tokens you kept, your 2026 DNA, the type of trader you were and a card to share. Take a screenshot of any story screen and the app offers a clean share card for it.

Purrfolio Recap is a new app, built from scratch during the hackathon window (from 1 December 2026) for the Superteam Long Tail track "Seeker Mobile Apps with Coingecko Data". It is separate from the existing Purrfolio app.

**Status: work in progress.** What works today and what is next is in [docs/PROGRESS.md](docs/PROGRESS.md).

## Try it in 60 seconds

1. Install the APK and sign in with any wallet: the Seeker's own wallet, or the Fake Wallet on an emulator.
2. A wallet with no trades in 2026 gets "Not much data". Tap **Try a real example wallet**.
3. The app adds `AdcvkciZKEn3KtmVhohqfT5njJ9p3PFTubz1VXpJ8XfB` and builds its recap, about a minute the first time.

The example wallet is a real Solana wallet we picked at random from recent traders, one that traded from January to December. No name is attached to it and its trades are real onchain data. It is not a recommendation. You can also paste any public Solana address under "Add more wallets". Without a Seeker Genesis Token a wallet can add one address.

## What is in this repo

| Folder | What |
|---|---|
| `mobile/` | The native Android app (Expo, React Native), started from the official Solana Mobile template `expo-kit-minimal`. Wallet sign in through Seeker Connect (Sign In With Solana). |
| `backend/` | A small server (Node, Hono). It is the only thing that talks to Coingecko. It checks the wallet's signature, reads the wallet's trades, and computes the recap as a job the phone polls. It also builds and pays for the transaction that seals a goal on Solana. |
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

## How Solana is used

- **Sign in.** The wallet signs a Sign In With Solana message through Seeker Connect and the backend checks the signature. Nothing goes onchain.
- **Seal it onchain.** At the end of the story the user picks one goal for 2027 and can seal it on Solana. The seal is one transaction with one Memo instruction. Its text is `Purrfolio Recap 2026 | goal: <goal>` and the signed in wallet signs it, so anyone can see which wallet made the promise. No $SOL and no token moves, and nothing is approved.
- **The fee is paid by our backend.** The backend builds the transaction with its own fee payer wallet and a fresh blockhash, signs it as fee payer and hands it to the app. The app passes it to the wallet with `signAndSendTransactions`. The wallet adds the user's signature and sends it. The user pays nothing.
- **What the backend signs.** Only a transaction it built itself: memo only, our text, the signed in wallet as the only other signer. The goal passes a strict filter first (letters and a few marks, six words at most, no digits, no links). Only a wallet with a finished recap can seal, and each wallet can seal one goal. The fee payer key lives only in the backend's environment variables, and the backend can spend nothing from that wallet but the fee of a seal.
- **Confirmed before stored.** The backend looks the transaction up on Solana itself and stores the promise (wallet address, year, goal, transaction signature) only when it is confirmed. Next year Purrfolio finds the promise by the wallet and checks the signature onchain.
- **Public and permanent.** A sealed goal is public on Solana and cannot be deleted or replaced. The app says so before the wallet opens. "Just set my goal" keeps the goal on the phone only.
- **RPC.** A Solana RPC node is used by the backend only for the seal: a fresh blockhash, the fee payer's balance, and whether the transaction landed. All market and wallet data comes from Coingecko.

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

## License

The code in this repo is under the Apache License 2.0, see [LICENSE](LICENSE). Not covered by it: the two audio files in `mobile/assets/music` (see Credits), and Mittens, the Purrfolio name and the art, which stay with Purrfolio or their authors.

## Credits

Data: [Coingecko API](https://www.coingecko.com/en/api). Built on the [Solana Mobile](https://docs.solanamobile.com) stack. Recap's website, terms and privacy: [recap.purrfolioapp.com](https://recap.purrfolioapp.com). Mittens and Purrfolio: [purrfolioapp.com](https://purrfolioapp.com).

Music: the two audio files in `mobile/assets/music` are not covered by the license of this repo and stay with their authors. Loading screen: "Elevator music" by Nassau of Lyrailie. Recap: "Solana summer theme song" by Maurice.
