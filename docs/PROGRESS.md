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
- Website shown by the wallet: https://recap.purrfolioapp.com from build 4 (`AppConfig.website`, with the icon `favicon.ico` there). Builds 1 to 3 showed https://purrfolioapp.com.
- DNA order: Cat coins, Memecoins, DePIN, AI agents, RWA, Gaming, Infrastructure, DeFi, Majors. Meme category or Pump Fun label means Memecoins. pump.fun token with no other label is a memecoin, a token with no label that is not from pump.fun is Other. Code: `backend/src/dna.ts`, result table: `docs/research/dna-categories.md`.
- Crypto age: oldest pool date when the genesis date is empty (it was empty for all 21 tested tokens).

## Decisions by Foxy (9 Dec, night)

- Bots: the cap is 50 pages per 30 day window (15,000 rows). Only a wallet that hits it gets no recap. No "200 decisions a day" rule. The screen: gold serif "beep boop", big "This wallet trades like a bot.", small "Mittens only sniffs humans. Try another wallet.", button "Add more wallets". Log how often the cap is hit, with no addresses.
- DCA and limit orders: one "plan" decision per DCA, until Foxy finds a wallet that uses them.
- DNA order and results stay. A small AI group is fine, $USDY out as a stablecoin is fine.
- Greeting: the name the wallet sends in the authorization (like "alice.skr"). No RPC. No name: the short address. `SOLANA_MAINNET_RPC_URL` stays empty. (Since 13 Dec it is Helius, for the Seeker Genesis Token check only; the greeting still uses no RPC.)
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

## Decisions by Foxy (9 Dec, session 3)

1. Loading shows Mittens for at least one full loop (4.8 s), also when the data is ready earlier.
2. Bot with several wallets: "One of your wallets trades like a bot.", its short address, "Remove it and continue" (the recap is built from the others) and "Add more wallets". One wallet keeps "This wallet trades like a bot."
3. Push notifications are cut. The slow state says: "Lots of people are opening their Recap right now. You are in the queue, so you can close the app and come back later. Your Recap will wait for you." The button is hidden, its code stays (`PUSH_ENABLED` in `mobile/app/loading.tsx`).
4. Mittens frames stay at 360 px for now.
5. Hosting: no Fly.io. Vercel Functions for the backend (a new project of its own on Foxy's account, from this repo's `backend` folder, Hobby plan) and Supabase for the data (job queue, finished recaps per wallet set, shared token cache, one shared limit of 500 Coingecko calls per minute). Never touch the existing Purrfolio project. The Coingecko key lives only in that Vercel project's environment variables. The app polls every 2 s and stops when the job is done. Nothing is created without Foxy's yes.
6. App name under the icon: "Purrfolio Recap" was cut on the Seeker ("Purrfolio Rec..."), so the label is "Recap" as Foxy said. Inside the app the name stays "Purrfolio Recap".
7. Icon: the files Foxy mentioned in `assets/icon/` were not found on this machine. The icon is built from the 1024 px image he sent in the chat (adaptive layers cut from it by script).

## Status (9 Dec, session 3)

New on the Seeker, real data only:

- **Wallet popup** shows "Application: purrfolioapp.com" on a fresh sign in (checked after a disconnect).
- **Icon and splash** in the app's colours, label "Recap".
- **Loading**: at least 4.8 s, polls every 2 s. **Slow state** with the new text, no button.
- **Bot screen for several wallets**, checked with Foxy's wallet plus one very busy wallet: the server found the bot in 62 calls and named it, "Remove it and continue" led to the recap of the wallet that was left. The signed in wallet can be the one removed: it stays signed in and the list says "trades like a bot, not counted".
- **Intro** with the $SOL line of 2026: one point per month (average of Coingecko daily prices, scaled on the server, no dollar amounts reach the phone), the line draws in 1.4 s, a gold dot rides it, "HIGH" and "LOW" mark the best and the worst month. This year: high in January, low in December. The Start button comes with story screen 1.

New in the pipeline:

- `decisions.ts`: rows become decisions. Rows of one transaction are netted per token (route tokens drop out), SOL with wSOL and staked SOL is one bucket, stable to stable swaps and staking moves are no decisions, under $5 is dust, fills signed by someone else (DCA, limit orders) merge into one plan when they are the same pair and at most 8 days apart.
- `tokens.ts`: token facts from tokens/multi (50 per call: symbol, name, Coingecko id, price, liquidity, 24 h volume, age of the biggest pool), kept 12 h in the shared cache. Which tokens count as SOL or as stablecoins comes from four Coingecko category lists (liquid-staked-sol, liquid-restaked-sol, stablecoins, yield-bearing-stablecoins), read once a day (5 calls). Token Info does not say this: its tags are empty for $USDC and $JITOSOL.
- `store.ts`: the shared cache behind one small interface, in memory today, a Supabase table later.
- `market.ts`: the $SOL line, kept 12 h.
- The gate now counts decisions (not raw transactions), so dust and stable swaps do not get a wallet past it.
- Foxy's wallet: 40 rows, 12 decisions, 12 tokens, 18 calls on a cold cache.
- `npm run check:decisions` prints counts for real wallets. Seen: recent $JUP traders are nearly all bots (5 of 6 hit the cap). One wallet with about 29,500 trades this year in 7 tokens stays under the cap (it never fills 15,000 rows in one window) and would get a recap for 115 calls.
- Checks: backend 47 tests, type check and lint clean on both sides.

Credits used so far: about 1,600 of 500,000.

## Hosting plan (Vercel + Supabase), built in sessions 4 and 5

Limits read from the official docs on 9 Dec:

- Vercel Hobby: a function runs 300 s at most. Memory is 2 GB with 1 vCPU and cannot be made smaller on Hobby. Per month: 1,000,000 function calls, 4 hours of active CPU, 360 GB hours of memory (that is 180 hours of function time), 100 GB transfer. Over a limit Vercel can pause the team, in most cases for 30 days, and it does not come back by itself. Scheduled jobs: once a day at most. Logs are kept for 1 hour only.
- Supabase Free: 500 MB database, 2 free projects per account, a free project is paused after 1 week with no activity, no limit on API requests.

What it means:

- A serverless function does not live between requests, so a job cannot sit in memory. The job row in Supabase holds the state and the work done so far (per wallet and window). "POST /recap" creates the row and keeps working after the answer (up to 300 s). Every poll checks the row; when nobody has worked on it for a while, that poll carries on. A heavy wallet is so never lost to the 300 s limit.
- Shared limit: one counter per minute in Postgres. A function reserves calls in small blocks before it calls Coingecko, so all functions together stay under 500 per minute.
- Tables: jobs, recaps (per wallet set and year), cache (token facts, category lists, the $SOL line, Fear & Greed), rate (calls per minute), sign in nonces, usage (per day: recaps, Coingecko calls, function seconds).
- Usage: every job writes its seconds and calls into the usage table, because Vercel keeps logs for an hour only. Rough room on Hobby: about 10,000 to 20,000 recaps a month, the memory hours run out first. A daily scheduled call keeps Supabase awake and warns in the log when a day used more than 5% of a monthly limit.
- Region: Vercel runs functions in US East (iad1), so the Supabase project should be in US East too.
- Keys: `COINGECKO_API_KEY`, `SESSION_SECRET`, `SIGN_IN_DOMAIN`, the Supabase URL and the Supabase service key, all only in the Vercel project's environment variables.

## Status (9 Dec, session 4)

Decisions by Foxy: short reports only (what is needed from him, nothing else); do not spend Coingecko credits on tests; bot rule a little stricter; the bot screens say how to reach us; the GitHub repo is public from now on; hosting is set up by Claude in a browser where Foxy signs in.

- **Bot rules** (numbers by Claude, `backend/src/trades.ts`): 40 pages (12,000 rows) in one 30 day window, or 25,000 rows in the year. Both bot screens end with "Think this is a mistake? Tell us on X: @purrfolioapp" (opens x.com/purrfolioapp).
- **Public repo**: https://github.com/dafox22/purrfolio-recap with a README. Before the first push the whole history was searched for keys (none) and Foxy's own .skr name in two comments and this file was replaced by an example name. The old history is kept only on this Mac as the branch `backup-before-publish`. Never push that branch.
- **Backend ready for Vercel and Supabase** (not deployed yet):
  - `src/server.ts` exports the app (Vercel finds it there) and still listens on a port for local runs. Routes moved to `src/routes.ts`.
  - With `SUPABASE_URL` and `SUPABASE_SECRET_KEY` set, everything shared lives in Supabase (`src/supabase.ts`, tables and functions in `backend/supabase/schema.sql`): jobs, the cache (token facts, category lists, the $SOL line, sign in nonces), the Coingecko limit and usage per day. Without them it all lives in memory, as before.
  - A job is worked on wallet by wallet and every finished wallet is saved. A worker starts no new wallet after 200 s. A running job nobody touched for 30 s is picked up by the next poll. After 8 pick ups it fails.
  - The shared limit: each function reserves Coingecko calls in blocks of 20 from one counter per minute (450 a minute for all together).
  - `GET /cron/daily` (Vercel calls it once a day with `CRON_SECRET`): clears old rows, keeps the free Supabase project awake and warns in the log when the month's usage gets high. The usage table is where to look: Vercel keeps logs for one hour only.
- Checks: backend 50 tests (all with fake data, no credits used), type check clean.

## Status (9 Dec, session 5): backend is live

- **Supabase**: project `purrfolio-recap` (org purrfolio, London, Free). Tables and functions from `backend/supabase/schema.sql` are in. The backend role needed explicit rights on the tables (now in the schema file). The storage code was run against the real project from the Mac: cache, nonces, the shared limit, jobs, parts and usage all work.
- **Vercel**: new project `purrfolio-recap` on Foxy's Hobby account, from this repo, root `backend`, functions in London (`lhr1`). Address: https://purrfolio-recap.vercel.app. Every push to `main` deploys. Six environment variables, pasted by Foxy: `COINGECKO_API_KEY`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SESSION_SECRET`, `CRON_SECRET`, `SIGN_IN_DOMAIN`. The session and cron secrets were made for the host and exist only there.
- Vercel only takes an entry file that imports hono itself, so `src/server.ts` builds the Hono app and mounts the routes.
- Checked on the host: `/health`, the sign in challenge (nonce stored in Supabase), `/cron/daily` without the secret gives 404, `/recap` without a session gives 401.
- **The app talks to the hosted backend by default** (`mobile/utils/api.ts`). For a backend on the Mac set `EXPO_PUBLIC_BACKEND_URL` in `mobile/.env.local`. Sessions from the local backend do not work on the host, so the phone signs in once more.
- `backend/.env.local` on the Mac also holds the Supabase address and secret key, so a local backend shares the same data.

## Status (9 Dec, session 6): the whole story is built

Foxy asked for the rest of the app in one go, with small problems and assumptions listed at the end. They are in "Assumptions made in session 6" below.

- **The story is one object.** When a job is ready the server computes the `Story` (`backend/src/story.ts`, with `story-dna.ts`, `story-early.ts` and `token-info.ts`), stores it in `jobs.story` and `GET /recap/:id` returns it. `STORY_VERSION` (now 6) makes old stored stories compute again. The phone keeps it in memory only.
- **New Coingecko calls**: Token Info per traded token (tags, holders, 24 h cache), coin categories for tokens that are a listed coin (7 days), the holders chart only for tokens that can win "You were early" (24 h), Fear & Greed for the year. A small real recap (12 trades, 3 tokens) costs about 19 calls.
- **Story screens in the app** (`mobile/app/story.tsx`, one component per part in `mobile/components/recap/`): 1 First trade, 2 Days on-chain and Market mood, 3 Quick guess and Most traded, 4 Longest hold, 5 Crypto age, 6 the DNA question and Your 2026 DNA, 7 You were early, 8 Still standing, 9 the pack and the year card with the type. A screen without data is left out and its step on the progress line with it.
- **The end** (`mobile/app/end.tsx`): the goal for 2027 (five fixed choices and "Other" for own words, kept on the device) and the Purrfolio slide with "Open Purrfolio" (opens the app, or its dApp Store page when it is not installed) and "Watch again".
- **Share sheet** (`mobile/components/recap/share-sheet.tsx`, cards in `mobile/features/share/share-card.tsx`): a screenshot of a story part opens it. The image is the app's own card at 1080 x 1920, never the raw screenshot. Targets: Save, X, Telegram, Copy link, More. Nothing happens on the questions, the pack, the goal and the Purrfolio slide.
- **New native modules** (the development build must be rebuilt after pulling): `expo-intent-launcher`, `expo-clipboard`, `expo-media-library`, `react-native-share`. The manifest names three apps the recap may look for (`mobile/plugins/with-app-queries.js`): Purrfolio, X, Telegram. All media and storage permissions stay blocked in `app.json`: saving a picture needs none on Android 11 and newer, and seeing a screenshot needs none on Android 14 and newer.
- Building on this Mac: `JAVA_HOME` must point at the Java inside Android Studio (the system Java is 8) and `ANDROID_HOME` at `~/Library/Android/sdk`.
- Checks: backend 85 tests (fake data only), type check and lint clean on both sides.
- Checked on the Seeker with the real wallet: screens 1 to 5, the pack, the year card (type Loaf), the goal, the Purrfolio slide, "Open Purrfolio" (opens the installed app), "Watch again", and the share sheet with all five targets (the saved image is 1080 x 1920, X and Telegram got the picture, nothing was posted or sent). The screenshot was made with the system screenshot key over adb. Screens 6, 7 and 8 were seen only with sample values on the Mac's own build, never committed: the real wallet has too few tokens for them.
- Android 14 and newer shows its own small notice when an app sees a screenshot ("Recap detected this screenshot"). That is the system, not the app.
- X has two share targets (chat and post), so Android asks which one the first time.

### Assumptions made in session 6

Data:
- First trade passes over tokens without a Coingecko ticker and trades that are still 2025 on the phone's calendar. The mood of a day is looked up by the phone's calendar date.
- Most traded and crypto age leave out SOL, liquid staking tokens, stablecoins and tokens without a ticker. A swap of two tokens counts for both.
- "Still trades" = known to Coingecko, at least $1,000 in pools and any trade in the last 24 h. A token Coingecko does not know counts as gone.
- Launch year = the oldest of a token's top pools (Coingecko's genesis date is empty for these tokens). The average is by tokens. **Wrong, fixed 13 Dec:** tokens/multi gives one top pool only, see "Crypto age dated by the first price".
- A hold runs from the first buy this year to the sale of everything (2% of the peak left counts as sold), over all wallets together. Transfers, buys before 2026 and dust under $5 are not seen. An open hold of a token that no longer trades is left out.
- DNA eras are calendar quarters named winter, spring, summer, autumn. A leader needs 3 trades and 35% of the quarter. At most three eras are said.
- You were early: the chart point must be within 8 days of the buy, "did not fall" means today is at least 70% of the peak after the buy, the growth is rounded down and holders to two digits. The Coingecko holders chart is weekly and starts around October 2024.
- Types: Zoomies needs at least 4 holds, Diamond Paw needs a second buy or a partial sale during the hold and no wrapped majors, a token under 1,000 holders is not named in the line under the card.

Screens:
- The footer says "Powered by Coingecko" where the boards say "Data: Coingecko" (the approved wording).
- Equal busiest days: the earlier one. Equal top moods: the one nearer to fear. A neutral day reads "The whole market was neutral that day."
- Hold: the "since" disc and "the one you did not let go" only for a hold of 30 days or more that is still held, otherwise "the longest you held on was".
- Standing: "all of your picks made it" and "none of your picks made it" for the two extremes.
- Year card: a stat without data is left out. Under 10 active days the fourth stat is "Longest hold". The pack opens on a tap, a swipe up or the arrow.
- Goal: nothing is picked when the screen opens for the first time, and "Set my goal" is off until a goal is picked. A goal set before is picked again when the screen opens. A swipe down goes back.
- The bubble on the Purrfolio slide says "I will be watching. Quietly." (the wording table), the board says only "I will be watching."
- "Watch again" goes back to the intro of the same recap, not to the opener.

Share:
- Share cards speak as "I" ("my first trade of the year", "this year I traded on").
- The mood card says the word ("Greed" + "days"), the DNA card the group word, never a percent.
- The year card image carries the goal for 2027 when one is set.
- "Copy link" copies https://recap.purrfolioapp.com (from build 4, Foxy 14 Dec; before that https://purrfolioapp.com) until the launch post on X exists (`AppConfig.shareLink`).
- X or Telegram not installed: the Android share menu opens instead.
- The share cards for First trade, Most traded and Longest hold name the token whatever its holder count. The 1,000 holders rule is applied only to the line under the year card and to "You were early".
- X gets the picture without any text.

## Decisions by Foxy (10 Dec)

- **2b Mood gauge is a fixed scale now.** With blocks sized by share the fear block could lie across the middle, so the needle stood right of the middle while the line said "fear days". Now: five equal blocks from extreme fear to extreme greed, the needle in the middle of the mood with the most days, the share as the number inside each block and as its colour (gold for the biggest). A mood without an active day stays dim. Build notes (the gauge rule) still say "sized by share".
- **Token logos.** The circles on the most traded list (3b) and on the two age cards (5) show the token's logo from Coingecko (`image_url` of `tokens/multi`, loaded by the phone from Coingecko's image servers). The first letter of the ticker stays as the stand in when a token has no logo or the picture does not load. Story version 7, token facts kept without a logo are asked for again.
- **Are airdropped spam tokens counted? No.** Checked on Foxy's wallets with $SWAG and $DMC: both were real swaps signed by the wallet (a buy and a sell each). The story is built from swaps only (Coingecko's wallet trades), a token that was only received never shows up.
- **5 Crypto age: a token is never younger than its first trade.** The launch date is the age of the oldest of the token's top pools today. A token bought in May 2026 whose pools of today were opened in October 2026 was dated October. Now the earlier of the two counts: the oldest pool or the wallet's first trade of the token.
- **6 DNA: the note "Counted by trades, not by money" is gone** (Foxy, 10 Dec). The corner says only "Powered by Coingecko". The warm line of the mixed case is "Why pick just one?" now (was "You taste everything once.").
- **6 DNA: a tap on a block of the chart shows its tokens** (Foxy, 10 Dec). A bubble over the month names the group, the month and the three most traded tokens of that block with their logo and their trades in that month. The grey block shows the top three of everything outside the shown groups. A tap on the same block or anywhere outside the chart closes it. No hit area help for small blocks (Foxy: the user has to hit it). No extra Coingecko calls: the server already knows the token, the month and the group of every trade. Story version 8. The bubble is not part of any share image.
- **7 You were early: a finger on the chart reads it** (Foxy, 10 Dec). While a finger rests on the holders chart or moves along it, a thin line, a dot on the curve and a small bubble show the holders and the date under the finger (three digits that count, "Today" at the right end). Lifting the finger hides it, a swipe up or down still moves the story. The server sends the date of every point of the line (`early.dates`), story version 9. No extra Coingecko calls. Known limit: a drag that starts at the very left edge of the screen is Android's own back gesture and leaves the story, as it did before.
- **7 You were early: the dot and the first number agree now.** The dot was placed by the time of the buy on a line drawn point by point, so after a gap in Coingecko's weekly readings it stood weeks too far right, on a much higher number than "from 180 holders". Now the line is drawn by the dates of its points and the dot sits on the weekly reading the first number comes from (the last one before the buy). A finger close to the dot snaps to it. Story version 10.
- **7 You were early: the reading closest to the buy counts** (Foxy, 10 Dec). Coingecko has one holders reading a week. The screen took the last one before the buy, which is always the lower one on a growing token. Now it takes the reading closest to the buy, before it or after it (equally far: the earlier one), so the number is always one Coingecko reported and is not always the kind one. Under "Powered by Coingecko" the screen says in small type "Based on the closest weekly snapshot". Story version 11. On Foxy's wallets the screen moved from $KERMIT (5x) to $TTWO (169x): the reading before that buy had 2 holders, under the minimum of 50, so the old rule threw the token out; the closest reading has 1,346.
- **8 Still standing: a tap on a dot names its token** (Foxy, 10 Dec). A bubble over the dot says "Still trading" or "Gone" and shows the logo, the ticker and the name of the token from Coingecko. A token Coingecko has no ticker for says "Unknown token". A tap on the dot again or anywhere outside closes it. The server sends one entry per dot (`standing.tokens`), story version 12. No extra Coingecko calls. Seen on Foxy's wallets: all five gone tokens have no trade in the last 24 hours, one of them ($RNGR) still has about 53,000 USD in its pools. Now that the dot has a name, "Gone" for such a token may read as wrong (see "Waiting on Foxy").
- **9 Year card: the DNA strip is proportional** (Foxy, 10 Dec). The pieces are as wide as their shares of the trades. When every word fits its piece the words stand inside, as before. When one does not fit, the strip gets thin and the words go under it, each with a dot in the color of its piece. The same card is in the share image. On Foxy's wallets the thin version shows ("Memes" does not fit its 17%).
- **The end: new goal choices and "Other"** (Foxy, design change of 9 Dec, built 10 Dec). Choices: Stake $SKR, Fewer memecoins, Try DeFi, Fewer night trades, Stake $SOL, and "Other" with a pencil. "Hold at least 6 months" and "Beat just holding $SOL" are gone; a phone that kept one of them starts again with nothing picked. A tap on "Other" opens a field under the chips: Instrument Serif italic, gold, placeholder "Write your own goal", "Your own words" and "N / 6 words" under it. At most 6 words and 48 characters, more is cut off while typing. An empty field shows "My own goal". The own goal is kept on the phone and shows on the Purrfolio slide and on the share card like the other goals. Boards F02_GoalA, V02_GoalOther, F02_Promise and F02_Next and build notes section 8 are replaced by the new ones. Different from the boards: the boards show five choices without Stake $SKR and "Other" over the full width; Foxy's message adds Stake $SKR, so "Other" is the sixth chip. The field takes a second line when the words do not fit one line. While the keyboard is up the page ends at the keyboard and the button stays in view. Checked on the Seeker: the chips, the field, the word limit, the promise slide and the share image.
- **The end: nothing picked first, and a filter on the own goal** (Foxy, 10 Dec). No goal is picked for the user, so a goal on a share card is always the user's own choice. The own goal passes a filter (`mobile/features/recap/own-goal.ts`, tests next to it): only letters, spaces and $ ' ! ? , - come through, at most 6 words, 16 characters a word, 48 characters in all. So the share image cannot carry an amount, a percentage, a wallet address, a .sol or .skr name, a link, a handle, an emoji or a hidden character. The filter runs while typing, before the goal is stored, when it is read back and once more where it is shown. The goal is kept on the phone only and is never sent to the backend. Not covered: rude words. A word list would be needed for that; ask Foxy if he wants one.
- **The end: numbers in the own goal become words** (Foxy, 10 Dec). A number up to 99 that stands alone is written as a word: "Hold 6 months" becomes "Hold six months", "21" becomes "twenty-one". While it is typed the number stays in digits and turns into the word at the next space or mark. Longer numbers, and digits next to letters or signs ("10x", "$50", "50%"), are still taken out, and the note under the field then says "Letters and numbers up to 99 only". No digit is ever stored or shown on the promise slide or the share image. The field's height follows a measured copy of its words, because the field does not always grow by itself when the filter rewrites the text. Known limits: a number typed in the middle of the text right before a word is taken out (type the space first); an amount written in words by hand ("ninety-nine") was always possible and still is.
- **Loading to intro: a softer handover** (Foxy, 10 Dec). When the recap is ready (and Mittens had her full loop), the lines stop, Mittens sits and looks at you (frame 8), the line says "Sniffed through everything. It's ready.", all dots are lit and the small hint goes. After 1.5 s the cat and the line fade out, lift 48 px and grow a little (0.52 s), then the intro comes with its own rise. So loading now takes at least 4.8 + 2 s. With reduced motion the line shows and the screen changes with no lift. "Not enough data" and the bot screen come as before, without the line. In development: /loading?preview=ready shows the ending alone. Checked on the Seeker with the real flow.
- **Smoother app** (Foxy, 10 Dec: "the transitions are not clean and it stutters"). Measured on the Seeker (120 Hz, 8.3 ms a frame) with Android's own frame statistics, the same walk every time. Three causes, three fixes:
  1. Every animated frame laid out the whole screen again, also for the slow drift of the lights (7.5 ms of the 8.3 ms). Fix: the Reanimated static flag `ANDROID_SYNCHRONOUSLY_UPDATE_UI_PROPS` in `mobile/package.json`. It is read when the native app is built, so it needs a new build (`./gradlew :app:assembleDebug` or `assembleRelease` in `mobile/android`, with Android Studio's Java as JAVA_HOME).
  2. Every screen drew its own ground with the two lights, 1.4 times the screen, and started the drift from zero, so the lights jumped at each change of screen. Fix: one `Backdrop` behind all screens in `mobile/app/_layout.tsx`, drawn at a quarter of the size and stretched; the screens are see-through.
  3. A new part or screen was built while the old one was still moving out, which dropped frames right at the start of the change, and two layers of big text were drawn over each other. Fix: two steps. The part on show leaves (0.2 s), then the next one is built and comes in (0.42 s). The same for screens: `useLeave` in `mobile/components/recap/screen.tsx` lets the content go before the next screen is opened (first screen to loading, intro to story, story to the end, "Watch again").
  Numbers for the ten story parts, development build before the fixes, then after, then the release build: middle frame 14, 11, 10 ms; slowest tenth 30, 18, 14 ms; slowest hundredth 61, 46, 34 ms; frames drawn in the same 23 s: 4398, 5394, 5742. The development build is slower by itself, so judge smoothness on a release build. Not done: the count up numbers still redraw from JavaScript on each step, and the first frame of a heavy part still takes long, now while nothing moves.
- **Longest hold: empty squares to the end of the year** (Foxy, 10 Dec). The gold squares stay as they were, one per day held with the last day in milk. After them come empty squares for the days left to 31 December, so the hold can be read against the rest of the year. The squares were cut off on the right (31 columns did not fit the width): now 30 columns at most, and more rows when needed (13 for a whole year). The server sends the first and the last day of the hold as days of the year (`hold.from`, `hold.to`, story version 13); the app only uses `to`. A calendar of the whole year with a row per month was tried first and dropped the same day at Foxy's word. Cost: the new story version made each stored recap build once more.
- **Longest hold: no labels under the squares** (Foxy, 10 Dec). "Bought", "Still held" and "<month> · sold" are removed. The squares stand alone; the screen reader text still says what they are.
- **Longest hold: the squares reach the right edge** (Foxy, 10 Dec: the gap on the right was wider than on the left). When the columns almost fill the width the squares grow up to 1.15 times so the last column ends where the content ends. Fewer columns (a hold that starts late in the year) keep their size and stay on the left.
- **Music and the spinning record** (Foxy, 10 Dec, handoff "music"). One shared player (`expo-audio`, already in the app, no new native build): the elevator track loops on the loading screen, fades out in 1 s when the intro opens, then the Solana song plays and loops to the end. The record (30 px, boards C70 and C71) sits at the top right above all screens, tucked in with 13 px showing; the pill with the song name comes out when a track starts and after a tap. A tap mutes for the session. Checked on the Seeker with Android's own player state: playing, muted (player paused, sound given back to other apps), background (stopped), back in front (playing), all story parts, the goal screen, and back to the opener (no record, player paused). Not checked: reduced motion on the phone. The handoff's build-notes.md was NOT copied over ours: it is older than our 10 Dec changes and carries the publisher's full name; only its record bullet was taken. Rights (Foxy, 10 Dec): the elevator track only needs a credit (README and the record's own label carry it). OPEN: the Solana song waits for Maurice's approval, so the commits with the audio are not pushed until Foxy says so.
- **The record after Foxy tried it** (10 Dec). Bigger (36 px). On the screens with the brand bar it sits under the line of the bar. Foxy's taps did not open the pill: taps sent by the computer always did, so the likely cause was the small touch area at the very edge of the screen; it is now much bigger. To be confirmed by Foxy's own finger.
- **The record: a tap in two steps** (Foxy, 10 Dec). A tap on the tucked record only brings the pill out; the music is muted only by a tap while the pill is out. Checked on the Seeker with the player state after each tap, playing and muted.
- **The Solana song starts on the ready line** (Foxy, 10 Dec). The loading screen asks for the song as soon as "Sniffed through everything. It's ready." shows; the elevator track fades out in 0.3 s. Leaving the recap still fades in 1 s.
- **Loading takes at least 5.75 s** (Foxy, 10 Dec). Also when the recap is already there, the ready line comes after 5.75 s at the earliest (before: 4.8 s, one loop of Mittens). Then the ready line (1.5 s) and the lift (0.5 s) as before.
- **The pill of the Solana song waits 0.35 s** (Foxy, 10 Dec; first 1.3 s, which was too long). The song starts on the ready line, its name slides out 0.35 s later. The elevator track still shows its name at once. The wait is a field of the track in `mobile/features/music/tracks.ts`.
- **Bug test and ten fixes** (Foxy, 10 Dec: "go through the whole app and find bugs and motion that does not fit", then "fix 1 to 10"). Walked on the Seeker in the release build with screen recordings, plus a read of the code. Fixed and checked on the phone:
  1. Two taps on "Open my Recap" a quarter of a second apart opened the loading screen twice; back from the intro then showed an empty loading screen with the elevator track. A screen that was asked to leave now takes no second tap until it is on show again (`useLeave`).
  2. Longest hold: a number on the way up could be wider than the last one (340 is wider than 341) and ran off the right edge. `BigText` measures the digits and presses such a number together for that moment; the end keeps its size.
  3. Quick swipes went missing (2 of 4). The swipe object was made anew on every change of part and lost the swipe under way; now the start point is kept in one place. A swipe made while a part leaves is kept and counts as one more part. The pack is never passed unopened.
  4. Goal for 2027 with the keyboard: the heading steps aside while the keyboard is up, so the choices, the field and the button sit above the keyboard both ways (tap on the field, tap on "Other"). The field lets go of focus when the keyboard closes, so "Other" opens it again.
  5. System back in the story is one part back (before the first part: the intro). On the promise it goes to the goal.
  6. App start: the splash mark faded on top of the big 2026. The mark now fades over the bare ground (0.22 s) and the first screen is drawn after it.
  7. Loading: a line goes (0.18 s) before the next one comes (0.38 s); they are never read through each other.
  8. The pill with the name of the song goes in when the loading screen lifts, and on every change of screen, so it does not lie over "gm, name" on the intro. Claude's choice: the pill of the Solana song is now out for about 1.2 s. A tap on the record brings it out again.
  9. The count of a number starts when the number comes into view (0.3 s after the part is built; 0.75 s for the numbers on a disc). Before, most of the count ran unseen.
  10. Pack: "tap to reveal" goes as soon as the pack opens.
  Not tested in the bug test: reduced motion on the phone, wallet sign in and sign out, the real share targets, other wallets.
- **The findings of the code read, fixed** (Foxy, 10 Dec: "yes, fix them"). App only, plus one field from the server.
  - Progress line: it has as many steps as this wallet has screens (a screen without data is left out), so it is full on the card. Checked on the phone with one screen taken out.
  - Type line of Diamond Paw: "and never let go" only when the token is still held. The server now sends `card.why.held` (no new story version, so no stored recap is built again and no Coingecko call is spent). A card from before takes it from the longest hold when it is the same hold, otherwise the line ends after the days.
  - No wallet to read (the signed in one taken out as a bot, the pasted ones removed): "Open my Recap" opens the wallet list, and the loading screen does the same. Before, loading asked the server with an empty list and stayed in the queue state for good. Not tested on the phone: it needs Foxy's wallets removed.
  - Loading with an expired session goes back to the opener under it, not to a second opener on top.
  - Still standing, Claude's layout for cases the boards do not show: from 100 alive on, the disc sits under the number beside the words (like on the longest hold) and the words wrap. More than 1,104 picks: one dot stands for several tokens ("One dot is N tokens" under the dots, left), the numbers stay the real ones, and the dots do not name tokens then. From 300 dots on the gone ones blink as one layer. Checked on the phone with test numbers (128 of 1,500), which were taken out again.
  - Quick guess: the choices are told apart by their place, so two tokens with the same ticker do not light up together.
  - Share sheet: an image that could not be made is made again on the next tap, and the target says "Try again" for a moment. X or Telegram not installed: the Android share menu opens (before, Telegram opened the store). Not tested on the phone: it would share from Foxy's accounts.
  - Music: a fade that takes over from another one goes on from the volume it has. When something else stops the player (another app takes the sound), the record stands still and says "MUTED"; a tap on the open pill plays again, and it follows when the sound comes back by itself. Checked on the phone: play, mute, play again, background and back. The case of another app taking the sound is NOT tested on the phone.
  - Bot screen: it keeps the text it opened with while it leaves, and "Remove it and continue" takes one tap only.
  - Left as it is: the share sheet needs Android 14 or newer to notice a screenshot (the Seeker has Android 16). The goal screen forgets a choice that was not set when the user goes back.
- **The next arrow is dark smoked glass** (Foxy, 10 Dec). One shared component, 48 px, fill rgba(12,10,18,0.42) over a blur (new package `expo-blur`, so the app was built anew), a 1 px Warm Milk ring at 40% on the inner edge, a thin arrow down (23 px, stroke 1.6). The nudge is gone. Pressed: lighter glass and 95%. Checked on the Seeker: the look, the pressed state, the tap. The blur costs about 1 to 2 ms on the median frame and no more slow frames (numbers in the build notes). Under the arrow there is only the soft ground, so with and without the blur the arrow looks almost the same (with it: a fine grain and a little darker). Foxy was told and decides whether the blur stays.
- **The music pill stays out again and names the author under the song** (Foxy, 10 Dec). Fix 9 of the bug test tucked the pill in when the loading screen lifts and on every change of screen; Foxy found that far too quick, so that is taken out and the pill is out about 3.6 s again. "NOW PLAYING" is gone: the song name is the top line and "by <author>" is under it, for both tracks. Muted says no word: the two lines go grey like the disc (Foxy, after seeing "Muted" there). The pill slides out 50 px, not 66, so its right edge stands on the side margin of the screen (Foxy: "not so far"; the exact place is Claude's pick). Checked on the Seeker: both pills, the time on the intro, mute and play again. Known: on the intro the pill covers the end of the "gm" line for about 1.5 s.
- **Taste age: the shine of the gold card no longer lies on the card before its first pass** (found by Foxy on the phone, 10 Dec). While the band of light waited 1.6 s for its first pass it stood upright on the left part of the card and washed out the start of the ticker. It now rests off the card, slanted, until it passes. Checked on the Seeker by recording the way onto the screen before and after. The other loops that start late (float, pack wiggle, card idle) begin from their rest pose and do not have this.
- **The progress line fills like a loading bar** (Foxy, 10 Dec). The step of the part on show grows while the motion of that part plays and is full when its last thing has come in; on a screen with two parts it goes to the half first. Nothing moves on by itself. The times per part are Claude's, read from the motion of each part (list in the build notes, section 3). Checked on the Seeker by recording two moves forward (DNA from the half to full, early from empty to full).
- **Year card: the tilt follows the finger and the phone again** (found by Foxy on the phone, 10 Dec). Three causes. The finger: the touch point was counted from the word or number under the finger, not from the card, so the lean jumped and looked stuck; it is now taken on the screen against the place of the card. Checked on the Seeker with a slow drag across the card, recorded before and after. The phone: the slow sway ran on top of the sensor all the time and hid it (it now runs only without a sensor), and a phone picked up after the card appeared left the card at its stop for good (the angle it counts from now moves along, and the card is flat again after about 4 s of holding still). The phone part is NOT tested by Claude: the phone lies on the desk during the tests, only the readings were checked (they arrive). Foxy tries it in the hand.
- **The progress is a column on the right edge** (Foxy, 10 Dec, spec in the build notes, section 3). The row of bars on top is gone, its 3 px of room stay. 9 bars (fewer when screens are skipped), 3 x 12 px, 5 px apart, 9 px from the right edge, centred; the bar of the screen on show is 26 px with a soft glow and fills from top to bottom with the motion of the part, as the line did. On a change of step the old bar shrinks and the new one grows in 0.35 s. Checked on the Seeker: every story screen captured, the fill and the change of step recorded. Foxy saw the close neighbours on a mock first (the discs on longest hold and DNA, the chart line on early) and said to leave the discs as they are.
- **Pushed to GitHub with both songs** (Foxy, 10 Dec: "push it with the song, I have the approval"). The work of 10 Dec was held back locally until the author of the Solana song said yes. Foxy has that yes now. The audio files stay outside the license of the repo (README).
- **Seven points from Foxy on the screens (10 Dec, afternoon).**
  - Days: his question about the warm line is answered in the build notes (section 14, 2a) with the three limits; no change yet. The hours under the calendar belong to the busiest day, so a gold disc "BUSIEST DAY Aug 27" now names it.
  - Quick guess: the answer part comes 1.1 s after the pick (1.7 s before).
  - Top tokens: a tap on a token of the list turns it gold and shows its days in the heatmap; a second tap takes it back. The backend sends the days of every listed token (`STORY_VERSION` 14, backend tests extended). **Not live until the backend is pushed**: with the story of version 13 the rows are plain rows. On the phone the tap was tried with stand-in days in the development build only (taken out again), so the real data is still to be seen after the deploy.
  - Year card: no motion sensor any more. The card floats by itself and a finger stops and turns it. `expo-sensors` is removed (with it goes the unused `ACTIVITY_RECOGNITION` permission at the next native build).
  - Opener: the tails of y and g in "Powered by Coingecko" were cut by a tight line box; the box is taller now, the line stands where it stood.
  - "Sometimes the share image is empty": **not reproduced.** 30 phone screenshots across every story part, in the development and the release build, also a fraction of a second after a swipe: the share card in the sheet and the 1080 x 1920 image the app makes were right every time. What can be empty is the phone's own screenshot when it is taken while a part is coming in (the screen is blank for about a second between two parts). Needs Foxy: on which screen, and is it the card in the sheet or the picture after Save, X or Telegram.
  - Checked on the Seeker: captures of the opener, the days screen, the top list in four states, recordings of the quick guess, of the card floating and of the card under a finger.
- **Longest hold as a month chart, "Longest streak" on the year card, the grass line at 75 days (Foxy, 10 Dec, late afternoon).**
  - Days: "You touched a lot of grass." now runs to 74 days, "You showed up. A lot." starts at 75.
  - Longest hold: the squares are gone, the 12 months stand as blocks and the gold sweeps over the days held, with "BOUGHT" and "STILL HELD / today" or "SOLD" at its two ends (spec in the build notes, section 14, 7 Held). Seen on the Seeker with Foxy's own hold (341 days, from Jan 3, still held): sweep, tick, pulsing end mark, labels. No wallet that sold after a short hold was at hand, so the other layouts (sold, short hold with the end label under the letters, a hold at the right edge) were looked at with stand-in dates in the development build only, taken out again.
  - "Bought before 2026" from the spec is not built: the recap never sees a buy before the year (see the build notes).
  - Year card and its share image: "Longest streak 341 days" in place of "First trade", with "First trade" as the stand-in for a missing hold screen or a missing mood screen.
  - The share card question: answered, see the next entry.
- **Share image carries the screen, the place in line on the loading screen (Foxy, 10 Dec, evening).**
  - Share image: the story part itself is drawn once more in its end state (number, disc, chart, cards, warm line), with the gold line and the white serif line in the user's own voice. Foxy dropped the "no percent" rule for it. The year card keeps its own card. Seen on the Seeker for all eight parts with a share card: the 1080 x 1920 image of each was pulled from the app and looked at, and one real screenshot opened the sheet with the new card.
  - How it is built: `components/recap/snapshot.ts`. Inside a snapshot the parts use `useStill()` (reduced motion or snapshot) in place of `useReducedMotion()` and `useScale()` is 1.
  - Loading: a recap that is not ready after 5 s shows a glass pill with the place in line and the time waited; the slow state now comes after 15 s (30 s before). The server sends the place as `ahead` with every answer about an unfinished job (2 new tests, 90 pass). Spec in the build notes, section 16.
  - Tested on the Seeker: Foxy's own recap, which is stored and comes at once, shows no pill and the first seconds are unchanged. The pill, "YOUR TURN", the time alone and the slow state with the pill were looked at through the development previews of the loading screen. **Not yet seen with a real slow recap**: the deployed server does not send `ahead` until this is pushed, and the app must not be pointed at a local server (its session secret differs, the app would sign Foxy out). The first recap after the deploy is computed anew (story version 14), which is the real test.
  - **Pushed and deployed (10 Dec, 16:40, with Foxy's yes): main at 0200426, story version 14 live.** The first recap from the Seeker after the deploy was computed anew in about 6 s: the pill came at 5 s with "YOUR TURN / Sniffing" and "0:05" (the server answered `ahead: 0`), the hint said "Almost there. Thanks for waiting.", then the ready line. The tap on the top list was seen with the real days: $HEEBOO and $RNGR turn gold, the label and the heatmap change to their days, a second tap brings $TTWO back. Still not seen with real data: a place above 0 (it needs other people's recaps running at the same time) and the slow state after 15 s.
  - The idea of a weekly notification from Mittens ("how is your goal going", with a pointer to Purrfolio): dropped by Foxy on 10 Dec, not built. Push stays cut as decided on 9 Dec.

- **Seal the 2027 goal onchain (Foxy, 10 Dec): built, not live, not pushed.** The whole spec is in build notes section 8b.
  - Backend: `src/solana.ts` (the memo transaction built by hand on node:crypto, the fee payer, four RPC questions), `src/seal.ts` (goal filter, recap gate, daily limits, ticket, confirm, promise store), routes `GET /seal`, `POST /seal/prepare`, `POST /seal/confirm`, tables `promises` and `seal_counts` with the function `seal_reserve` in `supabase/schema.sql`, `SEAL_FEE_PAYER_KEY` in `.env.example`. 14 new tests (104 pass).
  - App: gold "Seal it onchain", the glass "Check your wallet" state, the two error lines, "Just set my goal", the two versions of the Purrfolio slide, `signAndSendTransactions` through Seeker Connect with the bytes of the backend unchanged. 14 new tests of the steps (79 pass).
  - Made stricter than the spec asked, for the safety of the fee payer: only a wallet with a finished recap of its own can seal; the tries of a wallet are counted before the Solana node is asked; the backend decides alone whether a goal is sealed, by looking up its own signature on Solana; sealing turns itself off when the fee payer is nearly empty or its key is missing.
  - Seen on the Seeker through the development previews: the goal screen with the gold button, "Check your wallet", both error lines, the sealed and the not sealed Purrfolio slide. Against today's live server (which knows no seal yet) the goal screen is unchanged: "Set my goal".
  - The read-only RPC questions were tried once against the public mainnet node: they answer.
  - **Not done, needs Foxy:** no fee payer wallet exists, so no real seal was made. Not tested: Seed Vault wallet, Fake Wallet, closing the wallet, airplane mode during sending. Not known yet: whether the Seed Vault wallet leaves the transaction as it is (a wallet that adds a priority fee breaks our signature; then Foxy decides before anything is worked around).
  - **Foxy, 10 Dec, later: one seal per wallet for good, no cap for all wallets together ("we take what is in the wallet"), and a state for the user when the SOL runs out.** Built: the server prepares nothing for a wallet with a promise, the first seal stays, there is no shared cap, and an empty fee payer gives the line "We can't cover the fee right now. Set your goal and seal it later." Added by Claude: ten tries per wallet for good (so a wallet that never confirms cannot keep spending fees), and after a seal the end screen opens on the Purrfolio slide with the sealed goal. Tests: 106 backend, 80 app.
  - **Foxy, 10 Dec, later: the fee payer should be the wallet Purrfolio already shares, it has SOL.** Not done, and Claude advised against it: with that key in this project's server a leak here would also be a leak there, the first spec asked for "only a small SOL balance", and there is no shared cap any more. Advice: a new wallet for this alone, filled with a little SOL from the shared one. **Foxy decided (10 Dec): the shared wallet it is**, his reason: its key can leak from the other project's side just as well. Claude never sees the key: Foxy puts it into Vercel himself.
  - Assumptions to confirm: the extra lines "Sealing your goal", "No tries left for this wallet. You can still just set your goal.", "We can't cover the fee right now. Set your goal and seal it later." and "Solana has not answered yet. Tap again in a moment."; ten tries per wallet; the goal screen is not shown again after a seal; mainnet; the public RPC node; the explorer is explorer.solana.com; no rude-word list.
  - The Terms and Privacy drafts (recap-terms.md, recap-privacy.md) are not in this repo, so the sentence about the seal is not in them yet. The wording is in build notes section 13, legal pages.

- **Seal: live since 10 Dec, about 17:40.** Pushed with Foxy's yes (main at 8869ff1), the two tables are in Supabase (Foxy ran the schema), the key of the shared wallet is in Vercel (Foxy put it in), redeployed. The Seeker shows "Seal it onchain". First test by Foxy, closing the Seed Vault wallet: the wallet answers `session-closed`, not "cancelled", so the app said "That did not go through." Fixed in the app: a broken off session with nothing on Solana reads as a closed wallet, after a 2 s look. Two of the ten tries of Foxy's wallet were used by this. Then, with Foxy at the phone: closing the wallet shows "You closed your wallet." (he says it works), airplane mode during sending (he says it works, also after the network came back), and **the first real seal landed on mainnet at 16:41 UTC** ("Fewer memecoins", success, finalized, fee 0.00001 SOL from the fee payer, memo text right, checked by Claude in the explorer through "View transaction"). The Seed Vault wallet does not change the transaction. Foxy's wallet used 6 of its 10 tries and is sealed for good now, so further tests of the goal screen need another wallet. The goal screen no longer picks the goal of last time by itself (Foxy). Still to test: the Fake Wallet.

- **Permissions (10 Dec, Foxy: "only what is needed", the dApp Store had a problem with this last time).** The release build now asks for four, all without a prompt: `INTERNET`, `ACCESS_NETWORK_STATE`, `MODIFY_AUDIO_SETTINGS`, `DETECT_SCREEN_CAPTURE`. Taken out: notifications, the foreground media service with its two permissions, `VIBRATE` (with the unused `expo-haptics`), `WAKE_LOCK`, and `ACTIVITY_RECOGNITION` goes with the next build. The table and the reasons are in build notes, section 17. `expo prebuild` made the `android` folder again, so the release APK of 14:16 is gone from this Mac; the next one has to be built anyway. No APK was given to Foxy (his words: not yet). The Seeker runs a new development build with these settings.

- **Recaps are kept until the end of the year, and the legal pages are written (Foxy, 10 Dec, evening). Not pushed, not live.**
  - `daily_cleanup` in `backend/supabase/schema.sql`: the newest finished recap of a wallet set stays until 31 Dec 2026. A job that failed, never finished or has no story, and an older copy of a recap with a newer finished one, go after 2 days as before. From 1 Jan 2027 every job goes after 2 days again. No job younger than 2 days is ever removed. Nothing else reads the age of a job: the server reuses a recap for 12 hours only, and the app asks anew when a job is gone.
  - Checked: the whole schema file was run twice in a local Postgres (PGlite, outside the repo) with 13 jobs of every kind, before the day and after it, and against the old rule; the backend tests pass (106). **Live in Supabase since 10 Dec, 17:10 UTC** (Foxy: "do what you can"; Claude ran it in the SQL editor of the project, the function only, word for word the tested one). Checked there: the stored function is the new one, there is one function of that name, the backend's role can run it and the public role cannot, and the 17 jobs are untouched. The daily clean-up does run: `CRON_SECRET` is set on Vercel (Production and Preview), the cron `/cron/daily` is active at 05:00 UTC, and no rate row from before today's run is left although 7 jobs made Coingecko calls before it. Vercel marks cron jobs as "Legacy" and says to move to Schedules: not done, it works today.
  - `docs/legal/recap-web-prompt.md`: the terms, the privacy page and the page `/recap` for purrfolioapp.com, as one prompt for the AI that edits the website. See build notes, legal pages.

- **Before the Recap website and the store (Foxy's list, 10 Dec, night). Nothing pushed, nothing live.**
  - Opener: the line "By signing in you agree to the Terms and Privacy." with two links to the live pages (both answered 200 first); a signed in user sees "Terms and Privacy." The "and" is Foxy's wording. Seen on the Seeker: the buttons did not move, both links open the right page in the browser.
  - Goal screen: under the "Other" field, "Don't write anything personal. It stays public on Solana forever.", only where sealing is on. Seen on the Seeker with the keyboard up and down.
  - `daily_cleanup`: the note of a sealed goal is kept to the end of the year after its recap year (2026: removed from 1 January 2028), the counter with it. Foxy picked the end of 2027 over the 1 April 2028 of his list. Tested in a local Postgres, 16 checks. **Live in Supabase since 10 Dec, about 18:20 UTC**, run by Claude at Foxy's word and checked there (one function, the new rule, the rights, no row touched).
  - `docs/legal/recap-web-prompt.md`, privacy section 8, one sentence: the note and the counter "are kept until 31 December 2027 and removed in the first days of January 2028, or earlier if you ask". The same words as on the live page.
  - `LICENSE` at the root (Apache 2.0, no copyright line yet) and a License section in the README.
  - Logs and backups of Vercel (Hobby) and Supabase (Free): build notes, section 18.
  - Website: the three pages were already live when this list came. Their words and this repo's legal file are the same again, checked block by block (74 and 78). The drafts with the other design (outside this repo) carry PAGE 1, 2 and 3 word for word; their route patch no longer fits the website's code, because the website got its own Recap pages in the meantime.
  - Details: build notes, section 18.

## Crypto age dated by the first price (13 Dec)

- **The bug.** A user's recap said "your crypto taste is from 2026" with $PENGU as "brand new". $PENGU launched in December 2024. The launch date was the oldest of a token's top pools, but `tokens/multi?include=top_pools` gives **one** pool, the biggest today, and many big tokens moved to new pools: $PENGU, $BONK, $RAY, $JTO and $W all traded in a pool opened on 1 May 2026.
- **Checked on 17 tokens with the key (69 calls).** The top pool gave the wrong year for 9 (also $PYTH, $RENDER, $HNT, $ORCA). The oldest pool on the first page of `tokens/{address}/pools` was still wrong for 5 (pool history on Coingecko starts in 2022, and $RENDER and $HNT came from other chains). The first point of `/coins/{id}/market_chart?days=max` gave the right year for all 17. It comes a few days to three weeks after the first pool of a new token, so the earlier of the two counts.
- **Now.** Launch date = the earliest of: the first price of a listed coin (`TokenInfos.firstPrices`), the top pool, the wallet's first trade of the token. A token without a coin id (most pump.fun tokens) is dated as before.
- **Cost.** One call per traded listed coin, kept for all users to the end of the year. A wallet trading 30 listed coins pays at most 30 calls once; a popular coin is paid once for everybody.
- Story version 15: every stored recap is built once more when it is opened (the wallets come from the cache, so only the story's calls are paid). That counts as a new recap for the owner's 5 a day.
- Tests: 121 pass (one test for the first price, one recap test where $PENGU's pool says 2026 and its first price 2024).

## Coingecko audit and fixes (13 Dec)

- **Audit** of every Coingecko call (E1 to E9) against live answers, 344 calls: `docs/audits/coingecko-audit-2026-12.md`. 2 high, 2 medium, 5 low, 5 info findings, 4 product questions.
- **Fixed** (Foxy's yes):
  - H2: a story that missed a part because Coingecko failed (first prices, categories and holders, market mood) is stored with `partial` and made again on the same job when the recap is next opened, at most 3 times (`MAX_PARTIAL_TRIES`). No new job, so it takes no place of the owner's 5 a day. A part left out at the ceiling of calls is not partial.
  - L4: `TokenInfos` keeps only a 404 as an empty answer. A 400 is an error and is not kept.
  - I4: `from` and `to` of wallet trades are inclusive to the second. Comment, test fake and a test for a row on the edge of two windows.
- Story version stays 15. Tests: 129 pass.
- **Open for Foxy:** H1 (a hold sold in pieces under $5 reads as still held; proposal in section 8 of the audit, it needs the kept wallets read again), M1 (keep the bot verdict, waits for a sentence on the privacy page), M2 and M3 (product questions). `daily_cleanup` no longer removes a job that has a story while it is not ready (a partial story being made again), so a dead worker does not cost the owner a new recap. Tested in PGlite on the whole schema.

## Metrics check and fixes (14 Dec)

- **Check** of every number and sentence of the story against real wallets: `docs/audits/metrics-check-2026-12.md` (not in git). 24 findings, 2 high. 965 live Coingecko calls on 8 wallets; Foxy's limit was 400 and was raised to 1,000 during the check. **No more live Coingecko calls without Foxy's yes.**
- **Fixed** (Foxy's pick and wording, five local commits, details in build notes section 29):
  - N1, N6: "You were early" has three situations (early, wave, had). Only "early" makes a Scout. $SKR is out by its mint address, big coins from other chains get no screen and are not named as oldest or youngest in Crypto age.
  - N7: a leg under a dollar inside a decision of 5 dollars or more is not a traded token.
  - N4, N9: the Loaf line follows the active days; the DNA says "most" only from half of the trades.
  - N2, N5 (wording only): the longest hold and Diamond Paw no longer say the token is still held.
  - N3, N10: the note "Trades of $5 or more" under step 2; the gate says what counts and until which day the wallets were read (`readAt` from the server).
- Story version 16: every stored recap is built once more when it is opened (the wallets come from the cache, only the story's calls are paid), and it counts as a new recap for the owner's 5 a day. A stored "Not much data" is not made again: it shows the day its job was made.
- Tests: backend 224, app 101, `tsc` clean in both. No test on the Seeker yet: the new lines were not looked at on the phone.
- **Not pushed, not deployed, no APK.** The app texts need a new build to reach the phone; the server part (situations, $SKR, small legs, `readAt`) works with the old app, which reads every "You were early" as before.
- **Still open from the check:** the full fix of N2 (keep trades under 5 dollars as dust and count the balance), N8 and the low findings, and the questions in section 5 of the report.

## Waiting on Foxy

1. Nothing for hosting. One real recap ran from the Seeker through Vercel and Supabase: ready in 2.3 s, 18 Coingecko calls, the usage table counted it.
2. A wallet that uses Jupiter DCA or limit orders, to check who signs their fills.
3. Wording to confirm (screenshots in `screenshots/`): the wallet list, "Open my Recap", the error lines under the sign in button, the line "trades like a bot, not counted", and "Mittens only sniffs humans." on the several wallets bot screen.
4. Bigger Mittens frames (660 px) when there are some.
5. A screenshot with the real buttons on a story screen, to see the share sheet the way a user gets it.
6. The link for "Copy link" (the launch post on X). Until then it copies https://recap.purrfolioapp.com (build 4 on).
7. The year card image says "Get yours: Purrfolio Recap on the dApp Store" while the app is not in the store yet.
8. A wallet with many tokens (or a second wallet added), so DNA, You were early and Still standing show with real data.
9. The wording of the share cards and the choices in "Assumptions made in session 6".
10. Still standing, what counts as "gone": today a token is gone when its pools hold under 1,000 USD or nobody traded it in the last 24 hours. A token with money in its pools and one quiet day is named "Gone" too. Keep the rule, or count a token as gone only when the money is gone?

11. For "Seal it onchain" (build notes 8b), in this order: put the key of the shared Purrfolio wallet (Foxy's pick for the fee payer) into this project on Vercel as `SEAL_FEE_PAYER_KEY`, by himself, never pasted into the chat; run `backend/supabase/schema.sql` once more in the Supabase SQL editor (it adds two tables); say yes to the push. Then the tests on the Seeker, in this order because a wallet seals once: close the wallet, airplane mode during sending, then the real seal, and the Fake Wallet.
12. The legal pages are live and the links are in the app (10 Dec). `daily_cleanup` is live. Section 3 of the terms lost the sentence that nobody has to agree to the privacy page (website and this repo, 10 Dec), so it fits the opener line. `LICENSE` reads "Copyright 2026 Purrfolio". Open: whether the website keeps its pages or takes the drafts with the other design.
14. Stops for Coingecko credits (build notes section 20). The wording of the three notes on the loading screen and of "Daily limit reached." is approved (Foxy, 14 Dec). Open for Foxy: the number 5 for new recaps per wallet per day, the sentence for the privacy page about the marks of added wallets (the stops are live, the page does not name the marks yet), one new recap from the phone to see the live path, and what Coingecko does when a month goes past the plan.
15. dApp Store review of 11 Dec (build notes section 21): sent back. The wallet name is "Recap" now; the host the wallet shows stays purrfolioapp.com (Foxy: leave it). Sent back again for the host; solved in build 4 (item 18). A reply to the store was drafted for Foxy, he sends it with the new APK (version code 3).
16. Read once, kept to the end of the year (build notes section 23): live since 13 Dec (`KEEP_BOT_VERDICTS=1`, the privacy page of 2026-12-13 names it).
17. Credit stops, Seeker Genesis Token, Telegram alerts and the new sign in (build notes sections 20, 25, 26, 27): live since 13 Dec, all seven `backend/supabase/2026-12-*.sql` run in production. Checked on the Seeker on 14 Dec: the 76-character nonce signs and verifies, and the token check through Helius finds the Seeker Genesis Token (10 added wallets). The waiting screen ("Daily limit reached." with the countdown and the place in line) is only in the code: it ships with the next APK (version code 4), which Foxy has not asked for yet. Its wording is not confirmed by Foxy.
18. Build 4 for the dApp Store (build notes section 28): the music is back (both songs, Foxy 14 Dec, `MODIFY_AUDIO_SETTINGS` allowed again); the wallet shows `recap.purrfolioapp.com`, checked on the Seeker on 14 Dec with the signed APK, sign in and a recap work. Server live since 14 Dec. Open for Foxy: upload the APK (version code 4), set "App Website" to `https://recap.purrfolioapp.com`, write to the reviewer with the screenshot of the wallet's sheet. The row shows Recap's icon since the identity sends `icon.png`. `SIGN_IN_DOMAIN` on Vercel is no longer read and can go.
19. Privacy page, two sentences for the website (14 Dec): `docs/legal/recap-web-prompt.md` follows the live pages again and is two sentences ahead of them (privacy sections 4 and 10, listed in the file under "Waiting for the website"). Foxy gives them to the AI of the website; when they are live, that section comes out of the file. Build notes section 18, "The legal file follows the live pages again".
13. First dApp Store build (10 Dec, night): music is off (`file: null` in `tracks.ts`, no audio file in the APK, `MODIFY_AUDIO_SETTINGS` blocked), package `app.purrfolio.recap`, version 1.0.0 (1). Signed with our own key from `~/purrfolio-keys` by `mobile/scripts/sign-release.sh` (build notes, section 19); Foxy keeps a backup of the key and its password. Open: a run on the Seeker, and whether the two audio files stay in the public repo while the approval is pending.

## Next steps

1. Foxy walks through the whole story on the Seeker and takes a screenshot with the real buttons.
2. A wallet with many tokens, to see DNA, You were early and Still standing with real data.
3. The release build (own keystore), the dApp Store listing and the demo video.
4. Hosting: watch the usage table and the Vercel usage page as real use starts.
5. **Open question (Foxy, 10 Dec): put the recap on the web too?** Not decided. To weigh: the hackathon track asks for a native Android app, so a web page can only come on top of it (a landing page, or a page a shared link opens).
6. **Open question (Foxy, 10 Dec): what should "Copy link" copy when a screenshot opens the share sheet?** Today it copies https://recap.purrfolioapp.com from build 4 (see "Waiting on Foxy", the link for "Copy link"). It hangs on question 5: with a web page the link could open that page.
7. **To do (Foxy, 10 Dec): a recap for any public address, and a sample address in the README, so every judge can see a recap.** Today a recap needs a sign in with a wallet first; after that any public address can be added (up to 10) and the signed in wallet can be left out. To settle before it is built: (a) every new address costs about 18 Coingecko calls, so the hard stop for credits (security list, item 2) comes first or with it; (b) the rule "no wallet addresses in the repo" must be lifted for the one sample address, and Foxy picks that address; (c) whether a judge still signs in with any wallet and then types the address, or the app opens without a sign in.

## Security to do before the dApp Store (audit of 10 Dec, nothing fixed yet)

Foxy, 10 Dec: "put it on the to-do list", the screens come first. The audit read the whole backend and app, searched the git history of every branch and the release APK for the real keys (none found), read the APK's signer, manifest and permissions, ran `npm audit` and sent a handful of unsigned requests to the live backend.

Blocks the release:

1. **Own signing key. Done 10 Dec, see build notes section 19.** Before: the release APK is signed with the public debug key of the template (`CN=Android Debug`): anyone can sign an "update" of the app. Make a keystore outside the repo, wire a release signing config that survives prebuild, check with `apksigner verify --print-certs`. The key is for good: every later version needs the same one. Foxy picks and keeps the password. The test APKs handed out so far must be uninstalled before the first build with the new key.
2. **Stops for Coingecko credits. Built and live 10 Dec, see build notes section 20 (10 000 calls per recap and no stop for the month are Foxy's numbers).** Before: sign in is free for any throwaway keypair and `/recap` has no limit per user, per day or per month; a different spelling of the time zone makes a new job each time. Needed: a count of new jobs per owner per day, a hard monthly budget that refuses new jobs, one canonical time zone, and a ceiling of calls per job (the token info lookups have none today). Option that needs Foxy's yes because it needs an RPC: a Seeker Genesis Token check at sign in.

Fix before the release:

3. The session token and the wallet list are in plain AsyncStorage and the app allows backup: move the token to secure storage, turn backup off, clear an expired token from disk.
4. Links from outside reach every route (`purrfolio-recap://...`): send every outside path to the opener, turn the router's sitemap off, add a not-found page, keep the bot wallet out of route params, drop the `exp+` scheme from the release.
5. No rate limit on any route, and `/auth/challenge` writes a row per call: a firewall rule per IP on Vercel, a body limit, a nonce that needs no row until it is used.
6. Two workers can run one job (the heartbeat can stall, updates do not check the claim), and the usage count misses the hand-offs, so the 70% warning comes late.
7. The daily clean-up runs only when `CRON_SECRET` is set on Vercel. Check it there, and make the hosted server refuse to start without it.

Small:

8. Permissions nobody uses: `ACTIVITY_RECOGNITION`, `POST_NOTIFICATIONS`, the foreground media service, `VIBRATE`. **Done 10 Dec** (Foxy asked for a check before the dApp Store), `WAKE_LOCK` too. See build notes, section 17.
9. Template code for sending transactions is still in the bundle (nothing calls it; the app only asks for the sign in signature). Delete it with the unused packages.
10. Sign out leaves the recap in memory; the share images are never deleted.
11. The session lasts 30 days and cannot be revoked; the sign in message checks the domain and the nonce but not the statement and the URI, and the app does not pin them either.
12. The Coingecko fetch has no timeout and follows redirects; upstream error text goes to the log as it comes.
13. The app trusts the shape of the story and loads a token logo from any URL the data names.
14. Sharing opens only from a screenshot, which needs Android 14: no way to share below it.
15. `npm audit`: backend clean, app 6 moderate (css-what, minimatch), all in tooling.

Could not be checked from here: the Vercel and Supabase dashboards, whether Coingecko bills past the monthly credits, the app on the phone (it was locked).
