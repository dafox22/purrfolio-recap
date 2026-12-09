# Purrfolio Recap: progress

Last update: 9 Dec 2026, session 1 (reading and checks only, no app code yet).

## Done

- Read CLAUDE_CODE_PROMPT.md, build-notes.md, canvas.json, the opener board and a sample of screens.
- Checked the hackathon listing, the Coingecko docs, the Coingecko attribution guide and the Solana Mobile templates (findings below).
- Installed the listing's agent skills globally: solana-mobile, solana-mobile-wallet, solana-mobile-publishing, seeker-connect, seeker-domains, seeker-genesis-token, integration-privy, coingecko. They sit in `~/.agents/skills` (linked into `~/.claude/skills`). A new session loads them by itself; in an old session read the SKILL.md files from disk.
- Not done: `claude mcp add ...` (two commands). This Mac has no `claude` command on the PATH, and the Coingecko pro MCP needs the API key anyway. The docs are read from docs.coingecko.com (every page also exists as `.md`), the API is called directly.

## Machine

- macOS (Apple Silicon), Node 24.21, npm 11.19, git, `gh` logged in.
- Android SDK at `~/Library/Android/sdk` (platforms 36 and 37, build-tools 35 to 37, NDK 27.1). `adb` is at `~/Library/Android/sdk/platform-tools/adb`, not on the PATH. Set `ANDROID_HOME` in every build command.
- Java: no JDK 17. Only Android Studio's own Java 25 at `/Applications/Android Studio.app/Contents/jbr/Contents/Home`. Try it first as `JAVA_HOME`. If Gradle refuses it, install a JDK 17 or 21 into the home folder (no admin needed, Foxy must OK the download).
- Seeker: seen by adb as `SM02E4072816676` but state is `unauthorized`. Foxy must tap Allow on the "Allow USB debugging?" prompt on the phone.
- The handoff folder path has spaces ("solana wrapped by purrfolio"). Android native builds often break on spaces. Plan: create the repo at `~/purrfolio-recap` and copy build-notes.md, screens/, designs/ and this file into its `docs/`.

## Template pick (done: expo-kit-minimal)

`expo-kit-minimal` from `npx solana-mobile@latest create purrfolio-recap --template expo-kit-minimal`.
Why: Expo SDK 58, React Native 0.88, TypeScript, expo-router. Mobile Wallet Adapter (via `@wallet-ui/react-native-kit`) and Seeker Connect are already wired, Reanimated 4.7 and gesture-handler are already installed, and it ships a Fake Wallet test script. The other minimal option, `expo-web3js-minimal`, uses the older web3.js and has no Seeker Connect.

## Hackathon facts (checked 9 Dec)

- Build window 1 to 15 Dec. No exact closing time found on the pages. Results 22 Dec. Foxy should read the closing time on the Submit page.
- Analyst key: form https://tally.so/r/4arjxO by 12 Dec 23:59 UTC. The key is free only until 31 Dec.
- Analyst plan: 500 calls per minute, 500k credits per month, 1 credit per successful call. Overage is $0.0005 per call (the pricing page text suggests it is off unless turned on in the dashboard; not verified).
- Must be built during the hackathon. README must say the Recap is a new app built from 1 Dec.
- Judges install the APK and run connect and sign. Bonus: SKR, Seeker Genesis Token, dApp Store ready (not a `com.anonymous.*` package, release signed with our own keystore).
- Builder kit with a reference build per track: https://faint-thicket-5vqq.here.now/ (not read yet).

## Coingecko API facts (from the docs, not yet tested with a key)

Base `https://pro-api.coingecko.com/api/v3`, header `x-cg-pro-api-key`. `GET /key` returns plan, rate limit and credits left.

| Need | Endpoint | Notes |
|---|---|---|
| Wallet trades | `/onchain/networks/solana/wallets/{address}/trades` | `from` + `to` together, window max 30 days, `per_page` up to 300, `cursor` from `meta.next_cursor`. Fields: tx_hash, tx_from_address, block_timestamp, kind, from/to token address and amount, volume_in_usd, pool_dex. Docs example is eth only: Solana support must be tested first. |
| Still trades, pools | `/onchain/networks/solana/tokens/multi/{addresses}` | 50 per call, `include=top_pools` gives pool_created_at and reserve. Has last_trade_timestamp, volume_usd.h24, launchpad_details, coingecko_coin_id. No holders, no categories. |
| Categories, holders | `/onchain/networks/solana/tokens/{address}/info` | `categories`, `gt_category_ids`, `holders.count` (beta). No launch date field. |
| Holders history | `/onchain/networks/solana/tokens/{address}/holders_chart?days=max` | Beta, weekly points. |
| Fear & Greed | `/global/fear_and_greed_chart?days=365` | Daily, data from 14 Aug 2024. Buckets: 0-30 extreme_fear, 31-45 fear, 46-55 neutral, 56-70 greed, 71-100 extreme_greed. |
| SOL price | `/coins/solana/market_chart/range` | Daily. |
| Category list | `/onchain/categories` | GeckoTerminal categories, 50 per page. |
| Also exists | `/onchain/wallets/{address}/pnl`, `/onchain/wallets/{address}/balances` | Not used in the current flow. |

## Problems found (need Foxy's decisions)

1. Attribution wording. The guide's approved texts are "Data provided by Coingecko", "Source: Coingecko", "Powered by Coingecko API" (for on-chain data: "Powered by Coingecko API" or the GeckoTerminal versions), with a link. "Data: Coingecko" and "powered by Coingecko" are not on the list. The spelling "Coingecko" is right. Smallest change: corner text becomes "Powered by Coingecko API", the opener line becomes "powered by Coingecko API", both open coingecko.com/en/api on tap.
2. Crypto age has no data source as written: Token Info has no launch date. Options: date of the token's oldest pool (from tokens/multi), plus Coingecko `genesis_date` for listed coins. Test with the key, or cut the screen.
3. DNA groups depend on GeckoTerminal categories (docs examples: "Pump Fun", "Wojak"). Whether cat, AI, DePIN, RWA, gaming, DeFi categories exist on Solana tokens is unknown until tested. Risk: the 70% rule skips the DNA screen for most wallets.
4. Wallet trades on Solana is the base of the whole app and is not confirmed by the docs. First test once the key is here.
5. The free key ends 31 Dec. After that the app needs a paid plan ($129 per month) or it shows nothing.
6. Sign in has no job yet: the backend must check the signature, or it is decoration. "Add more wallets" has no designed screen (the opener board has no second state). Paste an address (then anyone can open anyone's recap) or sign with each wallet?
7. "Coingecko is the only data source" is our own rule, not the listing's ("other APIs welcome"). The .skr greeting needs one Solana RPC and is a listed bonus (SKR).
8. Share card text says "Get yours: Purrfolio Recap on the dApp Store" but the app is not in the store. Copy link has no link yet.
9. Night Shift Cat uses phone time, the recap is computed and cached on the server: the phone must send its time zone and the cache must include it.
10. Scope against 6 days: see the cut line below.

Leftovers in build-notes (I follow the newer rule, listed here so nobody is surprised):
- Section 0 says every screen has a gold disc; several screens lost it on 9 Dec.
- Warm line tables still list cut screens (1a, 9b) and a warm line for the card ("That was your 2026...") while sections 7 and 15 say the card has only the type line.
- Section 12 uses old board numbers ("screen 5" is You were early, "11" is Crypto age) and still describes the parked look back.
- Section 15 is headed "not confirmed by Foxy" but the whole card depends on it.
- Section 15 mentions a share card rule "name only for tokens with 1,000 or more holders" that is written nowhere else.
- You were early: the prompt lists 3 conditions, the notes list 6. "Holder count did not fall after the buy" on weekly beta data would throw out almost every token; proposal: "never below the count at the buy".
- Notifications: one push a day forever until opened. Nice to have anyway.

## Decisions by Foxy (9 Dec, evening)

- Attribution: "Powered by Coingecko" is approved by Coingecko's growth lead. Keep the opener line as designed.
- Sign in: explained to Foxy, the backend checks the signature. Extra wallets are added by pasting an address (no signature).
- Purrfolio is in the dApp Store as `app.purrfolio.native` (seen on the Seeker, installed by the store). "Open Purrfolio": open the app if it is installed, otherwise `solanadappstore://details?id=app.purrfolio.native`. The link resolves on the Seeker.
- Crypto age: Coingecko `genesis_date` when the token has a coin id and a date, otherwise the date of its oldest pool. Skip under 3 tokens with a date (existing rule).
- You were early: "the holder count never dropped below the count of the buy week". Everything else stays.
- .skr greeting: allowed, one Solana RPC on the backend. "Coingecko only" means the recap data.
- Nothing is cut. Do not plan around the date. Foxy steers the 500 wallet type test himself.
- First test wallet trades for Solana with the key. If it does not work for Solana: stop and tell Foxy before building on it.

## Project

- Repo: `~/purrfolio-recap` with `mobile/` (template `expo-kit-minimal`, Expo SDK 58, React Native 0.88), `backend/`, `docs/`.
- Android package: `app.purrfolio.recap` (same family as `app.purrfolio.native`).
- Build env: `JAVA_HOME=~/jdks/zulu17.68.203-ca-jdk17.0.20.1-macosx_aarch64/Contents/Home`, `ANDROID_HOME=~/Library/Android/sdk`, adb in `$ANDROID_HOME/platform-tools`. Neither is on the PATH by default.
- Seeker: Android 16 (API 36), 1200 x 2670, arm64. Wallet apps on it: Seed Vault wallet, Phantom, Jupiter.
- The template signs through Seeker Connect (`components/seeker-wallet-provider.tsx`), with connect, sign in, sign message and sign transaction already wired.
- Wallet trades test: `cd backend && npm run check:trades` (reads the key from `backend/.env.local`, prints no key and no full address).

## Category research (free keyless API, no credits)

- Onchain Token Info categories are mostly meme tags: $POPCAT "Animal, Cat, Murad Picks", $MEW "Cat, Animal, Dog, ...", $WIF "With Something, Dog, Animal", $BONK "Bonk Flippers, Charms Character", $JUP "Perpetuals Platforms". $RENDER, $IO and $W have none.
- Coingecko coin categories (via the token's `coingecko_coin_id`, `/coins/{id}`) are rich: $RENDER "Artificial Intelligence (AI), DePIN, ...", $HNT "DePIN, ...", $PYTH "Infrastructure, Oracle, DeFi, ...", $JUP "Decentralized Finance (DeFi), DEX, ...". They also carry noise (ecosystem, portfolio and index categories) that the mapping must ignore.
- So the DNA needs both: coin categories for listed tokens, onchain tags (Cat, Dog, Animal, launchpad) for unlisted ones.
- `genesis_date` was empty for $JUP, $HNT, $PYTH and $RENDER. Crypto age will mostly run on the oldest pool date.

## Decisions by Foxy (9 Dec, late)

- Corner text: "Powered by Coingecko" everywhere (replaces "Data: Coingecko"), same small quiet style, a tap opens https://www.coingecko.com/en/api. One config value: `AppConfig.attribution` in `mobile/constants/app-config.ts`.
- Website shown by the wallet: https://purrfolioapp.com (`AppConfig.website`).
- DNA order: Cat coins, Memecoins, DePIN, AI agents, RWA, Gaming, Infrastructure, DeFi, Majors. Meme category or Pump Fun label means Memecoins. pump.fun token with no other label is a memecoin, a token with no label that is not from pump.fun is Other. Code: `backend/src/dna.ts`, result table: `docs/research/dna-categories.md`.
- Crypto age: oldest pool date when the genesis date is empty (it was empty for all 21 tested tokens).

## Decisions by Foxy (9 Dec, night)

- Bots: the cap is 50 pages per 30 day window (15,000 rows). Only a wallet that hits it gets no recap. No "200 decisions a day" rule. The screen: gold serif "beep boop", big "This wallet trades like a bot.", small "Mittens only sniffs humans. Try another wallet.", button "Add more wallets". Log how often the cap is hit, with no addresses.
- DCA and limit orders: one "plan" decision per DCA, until Foxy finds a wallet that uses them.
- DNA order and results stay. A small AI group is fine, $USDY out as a stablecoin is fine.
- Greeting: the name the wallet sends in the authorization (like "alice.skr"). No RPC. No name: the short address. `SOLANA_MAINNET_RPC_URL` stays empty.
- Assets arrived (in `mobile/assets/recap/`): `recap-pack.png` is 756 x 1225, `mittens-sitting.png` is 384 x 384, the sniffing loop has 16 frames of 360 x 360 (not 12), 300 ms each. Nothing is missing.

## Status (9 Dec, end of session 2): M1 done

What works on the Seeker, with real data only:

- **Opener** (F02_Open). "Sign in with wallet" asks the server for a nonce, the wallet signs a sign in message, the server checks the signature, the domain and the nonce and hands out a session token (30 days). Verified with Foxy's wallet: server log "sign in ok".
- **Wallet list** behind "Add more wallets": paste an address, up to 10 with the signed in one, remove, "Sign out". There is no board for it, so it is built in the opener's style (copy by Claude, Foxy to confirm).
- **Loading** (F02_Load) with the Mittens loop, the six lines, the dots, the error hint with retries after 2 s, 5 s and 15 s, and the **slow state** (V02_LoadSlow) after 30 s or three failed retries. "Turn on notifications" asks for the Android permission and hides when it is already granted.
- **The recap job on the server**: reads all trades of every wallet for 2026 (30 day windows, cursor pages, newest window first), counts trades (one per tx_hash) and active days in the phone's time zone, then answers ready, not_enough_data or bot. Foxy's wallet: 12 calls, under a second.
- **Not much data** (F02_Empty, "this wallet" or "these wallets") and the **bot screen** next to it. Both end in "Add more wallets".
- **Bot cap checked on real wallets** (`npm run check:bot`): two very busy wallets both hit the cap. Finding the cap costs 50 calls and about 40 s. The log line is "bot cap hit: N of M recaps so far".
- **Intro**: only the greeting ("gm, alice.skr") and the headline so far. The $SOL line and the story screens are next.
- "Powered by Coingecko" in the corner and on the opener, a tap opens the Coingecko API page.
- Checks: backend 26 tests, app 33 tests, type check and lint clean.

How things are built:

- Backend: `backend/src/` has `auth.ts` (sign in), `coingecko.ts` (the only place that calls Coingecko: key from env, 450 calls per minute, retries with backoff, call counter per recap), `trades.ts` (year fetch and the cap), `recap-jobs.ts` (queue, gate), `server.ts` (routes). Jobs and sessions live in memory for now.
- App: screens in `mobile/app/` (index, wallets, loading, no-data, bot, recap), shared parts in `mobile/components/recap/`, session in `mobile/features/session/`, the job follower in `mobile/features/recap/`.
- Facts learned about wallet trades: `to` is exclusive and must not be in the future, `from` and `to` take UNIX seconds, the window is 30 days at most. A date alone means midnight UTC.
- Android cuts glyphs at the line box when the line height is smaller than the font. Big headlines go through `components/recap/hero-text.tsx`, which draws each line on its own.
- The template's `reset-project` script and its test are removed: it deletes `features/`, which now holds our code.
- `backend/.env.local` now also has `SESSION_SECRET` (made on this machine), so sessions survive a server restart.

Run it:

1. Backend: `cd backend && npm run dev`
2. Bundler: `cd mobile && npx expo start --dev-client` (not with `CI=1`: that turns file watching off and the phone keeps old code)
3. Phone: `adb reverse tcp:8081 tcp:8081` and `adb reverse tcp:8787 tcp:8787`, then open the app.
4. Look at one state alone (development builds only): `adb shell am start -a android.intent.action.VIEW -d "purrfolio-recap://bot"`, also `no-data`, `loading?preview=normal`, `loading?preview=slow`.

Credits used so far: about 900 of 500,000 (most of them in the bot cap check).

## Waiting on Foxy

1. Backend host (proposal: Fly.io, one small Node service with SQLite). Needed before anyone else can use the APK: today the app talks to the Mac over USB.
2. Push notifications need Firebase (a cloud account, Foxy must approve). Until then the slow state promises a notification that nothing sends.
3. A wallet that uses Jupiter DCA or limit orders, to check `tx_from_address` for them.
4. Wording to confirm: the wallet list ("your wallets", "Count them together.", "Paste a wallet address", the hint under it), the button "Open my Recap" when already signed in, and the short error lines under the sign in button.
5. Loading is over in under a second for a small wallet. Keep it that short, or show the cat for a minimum time?
6. The bot screen says "This wallet" also when several wallets were added and only one of them is the bot.
7. The cat frames are 360 px and are shown at 660 px on the Seeker (220 dp at 3x), so they look a little soft. Frames of 660 px would be sharp.

## Next steps

M2: the rest of the pipeline (group rows by tx_hash into decisions with net token amounts, tokens/multi, Token Info, coin categories, holders chart, Fear & Greed, SOL chart), the shared token cache, stored recaps (SQLite), then M3: the story screens with real data, starting with the intro's $SOL line.
