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

## Template pick (waiting for Foxy's OK)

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

## Proposed plan

Repo layout: `app/` (Expo app from the template), `backend/` (TypeScript service), `docs/`.

Backend host proposal: one small Node service (Hono + SQLite file for the job queue, token cache and finished recaps) on Fly.io or Railway, about $5 a month. One process, no extra queue or Redis. Alternative: Cloudflare Workers + D1 + Queues (cheaper, more moving parts).

- M0 (day 1): scaffold from the template at `~/purrfolio-recap`, rename the package to a real id, run on the Seeker, backend skeleton, `.env.example`.
- M1 (day 1 to 2): connect + sign in message with MWA, backend checks the signature, wallet list. Endpoint tests with the real key on a few wallets, report to Foxy.
- M2 (day 2 to 3): pipeline, cache, job queue, the screen rules as pure functions with tests.
- M3 (day 3 to 5): screens in flow order with real data, gate and skipped screens, loading and error states.
- M6 (day 5 to 6): README, release APK, screenshots, demo video plan.
- If time is left: M4 share sheet and cards, card tilt, pack rip polish.

Cut line proposal for 15 Dec: no push notifications, no music, no 500 wallet test run, no credits screen. Share sheet only if M3 is done by day 5. Screens that cannot be verified with real data (Crypto age, maybe DNA) are skipped by their own rules instead of shipping guesses.

## Waiting on Foxy

1. Tap Allow on the phone's USB debugging prompt.
2. Claim the Analyst key (form above) and, when it arrives, paste it into `backend/.env.local` himself (file will be created in M0).
3. OK for: template `expo-kit-minimal`, repo at `~/purrfolio-recap`, the attribution wording change, the cut line.
4. Decide: .skr greeting with one RPC (yes or no), how extra wallets are added, backend host.
5. Confirm the exact submission closing time.

## Next step for a new session

Read this file and CLAUDE_CODE_PROMPT.md. If Foxy has answered the points above, start M0.
