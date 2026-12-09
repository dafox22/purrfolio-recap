# Build Purrfolio Recap (Seeker app for the Long Tail hackathon)

You are building **Purrfolio Recap**: a Spotify Wrapped style story of a Solana wallet's 2026, as a native Android app for the Solana Seeker phone. It is open source and it is our entry to the Superteam Long Tail track "Seeker Mobile Apps with Coingecko Data":
https://superteam.fun/earn/listing/long-tail-seeker-mobile-apps-with-coingecko-data

I am Foxy (Karel), solo founder of Purrfolio. The UI/UX is finished and approved. Your job is to turn it into a working app plus a small backend, test it on my Seeker that is connected to this notebook by USB, and get it ready to submit.

**Always ask me when you are not sure or need more info.** Do not guess product decisions. Ask short questions, a few at a time.

---

## 0. First step: set up your tools (do this yourself)

Foxy is not a developer, so you run the setup, not him. Run these four commands in the terminal (they come from the hackathon listing):

```
npx skills add solana-mobile/solana-mobile-skills -g -y
npx skills add coingecko/skills -g -y
claude mcp add --transport http coingecko https://mcp.pro-api.coingecko.com/mcp
claude mcp add --transport http coingecko-docs https://docs.coingecko.com/mcp
```

Foxy uses Claude Code in the Claude desktop app, not in a terminal. New skills and MCP servers only load in a new session. So before you ask for a restart, write your progress to `docs/PROGRESS.md` (what is done, what is next, open questions). Then tell Foxy in one simple sentence to start a new Claude Code session on this same folder in the desktop app and write "Read docs/PROGRESS.md and CLAUDE_CODE_PROMPT.md and continue". If a command fails, explain why in plain words and fix it yourself if you can.

Also check the machine before you build: Node LTS, Java 17, Android SDK platform tools (`adb`) and what `npx expo run:android` needs. Detect the operating system yourself. Install what is missing if you can do it without admin rights, otherwise tell Foxy exactly what to click or download, one step at a time.

Keep `docs/PROGRESS.md` up to date after every milestone, so any new session can continue.

## 1. What you get (in this folder)

- `build-notes.md` is the source of truth for every screen, text, rule, colour, motion and edge case. Read it fully before planning. If a design board and the notes disagree, the notes win, and tell me about the difference.
- `screens/` holds a PNG of every approved screen (390 x 844, the end state after the entrance motion). Look at these first: this is what the app must look like.
- `designs/` holds the same screens as HTML boards (`*.dc.html`). Read them for exact sizes, colours, fonts, spacing and the CSS animations (keyframes, delays, easing). They were made in a design tool: values in `{{double braces}}` and `<sc-if>` blocks are filled by the small class in the `<script type="text/x-dc">` at the bottom, so read that script for counters and states. They are design references, not code to ship: rebuild them in React Native.
  - `F02_*` = the sample wallet (the main case). `V02_*` = the other cases of a rule (other DNA groups, other types, short hold and so on).
  - `F02_Heat`, `F02_Guess`, `F02_DNA`, `F02_Type`, `F02_Next` are "live" boards that play all parts of one screen with taps.
  - `canvas.json` has the board order and titles (`boards` with x/y positions: left to right is the flow).
  - The sample numbers in the boards are design placeholders. The real app never shows fake or demo data.
- Screen order is in build-notes section "Screen list" (9 steps on the progress line). Screens 9a and 10 (the look back) are parked: do not build them. The 9b result screen is cut too (ignore its mentions in section 0).
- build-notes sometimes says "data spec K5" or "K7". You do not have that file: the rules you need are written in section 4 of this prompt and in build-notes section 12.

Copy `build-notes.md`, `screens/` and `designs/` into the repo under `docs/` so the next session has them.

## 2. Hackathon hard rules (from the listing, check it yourself too)

- **Start from an official Solana Mobile template:** scaffold with `npx solana-mobile@latest create` and pick the Expo / React Native template (templates.solanamobile.com). This is required. Tell me which template you picked and why before going on.
- Native app only (Expo / React Native). No web wrapper, no PWA.
- **Wallet flow:** the app must connect and sign through Mobile Wallet Adapter (or Seeker Connect). Judges install the APK and run connect and sign. Our opener does: connect the wallet with MWA, then sign a short sign-in message (Sign In With Solana style) to prove the wallet is yours. Extra wallets (up to 10, see the opener board) are added after that.
- Works against mainnet (we only read on-chain history; signing is a message signature).
- **Coingecko data is central and attributed** wherever it is shown, following https://brand.coingecko.com/resources/attribution-guide . The designs say "Data: Coingecko" and "powered by Coingecko". Check these against the guide (spelling of the name, logo or link rules). If they do not comply, show me the smallest change before you change any copy.
- **Never ship the Coingecko key in the APK.** All Coingecko calls go through our own backend. Never commit a key. `.env.example` with no real values.
- Submission needs: public GitHub repo, installable APK linked from the README (GitHub release), demo video up to 3 min showing the wallet flow on the Seeker, README with setup steps, `.env.example`, a "How Coingecko API is used" section, a "How Solana Mobile is used" section, 2 to 4 screenshots or GIFs.
- Not accepted: claimed features that are not in the code, a template with only a new skin, leaked keys, fabricated results.
- Bonus: Seeker specific features and dApp Store readiness.

## 3. Rules that always apply (mine)

- Keys only on the server side, in env vars and `.env.local`. Never log them, never print them, never put them in the repo or in the app bundle. A leaked key disqualifies us.
- **Coingecko is the ONLY data source.** Anything we cannot get from Coingecko is not shown. (Open point: the .skr name greeting needs a Solana RPC. Ask me before adding any RPC.)
- No fake or demo data, ever. If data is missing, the screen is skipped by the rules in build-notes section 12.
- Share images never contain amounts, wallet addresses, .sol names or percentages. Exact dates are fine.
- The cat never says "sell". No advice, no suggested limits, no "better than X% of wallets".
- Every ticker carries the $ sign ($JUP, $SOL).
- Never use em dashes or similar dash characters in UI copy, code comments, commit messages or docs.

## 4. Architecture I expect (propose changes if you see a better way, then ask)

**App:** Expo + React Native from the template, TypeScript, Reanimated for motion, a vertical story feed (swipe up = next part, swipe down = back, round arrow button), share sheet opened by a screenshot (`expo-screen-capture`, see build-notes section 1), share card rendered off screen at 1080 x 1920. Fonts: Inter Tight and Instrument Serif italic. Exact colours in build-notes section 0.

**Backend:** a small TypeScript service I can host cheaply (ask me where; suggest one option). It:
- holds the Coingecko key (Analyst plan) and is the only thing that calls Coingecko,
- runs each recap as a job in a queue (the phone polls the job state; loading, slow and error states are in build-notes section 16),
- keeps a shared token cache (12 to 24 h) so popular tokens are fetched once for all users, plus shared daily data (SOL chart, Fear & Greed chart, trending pools),
- stores the finished recap per wallet set so it is not computed twice,
- respects the rate limit (500 calls per minute on Analyst) and retries failed calls with backoff.

**Data pipeline (Coingecko onchain endpoints, network `solana`):**
1. Wallet trades for 2026 in 30 day windows (13 windows, 300 per page, follow the cursor, at most 20 pages per window). Normalise like this: group rows by `tx_hash` (one swap = one decision), count only the wallet's own decisions, merge DCA / limit orders into one "plan", treat SOL + wSOL + liquid staking tokens as one bucket, ignore stable to stable swaps, ignore spam and dust (under $5).
2. `tokens/multi` (50 tokens per call): still trades (liquidity, volume), pool created time, launchpad state. Used by Held, Still standing, Crypto age.
3. Token Info per token: categories (for the DNA groups) and today's holder count.
4. Holders chart (`holders_chart?days=max`) only for "You were early" candidates: bought in 2026, **still trades** (Foxy, 9 Dec), 1,000+ holders today. No other cap.
5. Fear & Greed chart (shared) for 1b, 2a, 2b and the card. SOL market chart (shared) for the intro.

Expected cost per recap: about 55 calls for a normal wallet and about 350 for a heavy trader, with the shared cache. Token Info is the biggest part. Log the number of calls per recap (no addresses in logs) so we can see real numbers.

**Verify before you build on it** (with a real key, on a few real wallets, and report back to me):
- wallet trades really return Solana data for 2026, including pump.fun buys, and how routed Jupiter swaps look (rows per `tx_hash`),
- `tx_from_address` for Jupiter DCA / limit orders,
- the field names for categories and holders in Token Info,
- holders chart coverage for smaller tokens (it is beta),
- what happens to a key after the monthly credits run out.

## 5. Test on my Seeker (connected by USB to this notebook)

- Check `adb devices` first. If the phone is not listed, tell me what to enable (developer options, USB debugging, allow this computer) and wait.
- Use a development build on the real phone (`npx expo run:android` with the device selected, or a dev client). Expo Go will not work with Mobile Wallet Adapter.
- Test connect and sign with the Seed Vault wallet on the Seeker. Never type, store or ask for my seed phrase or private keys. If the wallet asks me to approve, tell me and wait.
- After each screen you build, take a screenshot from the phone (`adb exec-out screencap -p > shot.png`) and compare it with the design board side by side. Fix differences in layout, size, colour and motion before moving on.
- Test the screenshot share sheet with the real hardware buttons (adb screenshots are not detected, see build-notes section 1).
- Also test the "Not much data" gate, a skipped screen and the error / slow loading states.

## 5b. Keys and accounts

- Foxy claims the free Coingecko Analyst key for the hackathon (form deadline 12 Dec 2026, 23:59 UTC). Ask him to paste the key into `backend/.env.local` himself. Never ask him to paste it into the chat and never print it.
- Ask before you create the public GitHub repo, push, publish a release or create any cloud account (backend host, Firebase). Foxy approves each one.

## 5c. Deadline and priorities

The hackathon deadline is 15 Dec 2026 (confirm with Foxy). Build in this order and keep the app working after each step:
1. Must have: template app, connect and sign with MWA on the Seeker, backend with the Coingecko pipeline, all screens of the flow with real data, the gate and skipped screens, APK release, README.
2. Should have: the share sheet and share cards, all motion polish (card tilt, gauge, pack rip).
3. Nice to have: push notifications, music, the type test runs on 500 wallets.
If time gets short, tell Foxy early what will not make it.

## 6. How to work

1. Read everything, then write a plan (milestones, folder structure, backend host choice, open questions) and show it to me **before writing code**.
2. Milestones I suggest:
   - M0: template scaffold, repo, backend skeleton, env setup, run on the Seeker.
   - M1: connect and sign with MWA on the Seeker, wallet list (up to 10), the endpoint checks above.
   - M2: data pipeline and the cache on the backend, with tests on real wallets.
   - M3: screens in flow order (opener, loading, intro, then steps 1 to 9, goal, Purrfolio slide), motion as specified.
   - M4: share sheet and share cards.
   - M5: notifications (Firebase Cloud Messaging; check it works on the Seeker first).
   - M6: README, `.env.example`, APK release on GitHub, screenshots, help me plan the 3 minute demo video.
3. After each milestone: show me what works (screenshots from the phone), what is left, and any question. Commit in small steps with clear messages.
4. Use the installed Solana Mobile and Coingecko skills and the Coingecko MCP / docs MCP when you need API details. Do not rely on memory for endpoint shapes.

## 7. Open points to ask me about (do not decide alone)

- .skr name greeting (needs a Solana RPC, which is not Coingecko).
- Coingecko attribution wording and logo, if the guide needs changes.
- Where to host the backend and the queue / cache.
- Assets I deliver: the gacha pack picture `recap-pack.png` (874 x 1416), Mittens pictures (loading animation frames, the end slide), the music files. Use clear placeholders until then and list what is missing.
- Anything in build-notes marked "not decided", "Claude's proposal" or "TODO".

## 8. Done means

The APK installs on a fresh Seeker, connects and signs with MWA, builds a real recap from Coingecko data for a real wallet, every screen matches its design board, skipped screens and the gate work, sharing works, no key is in the APK or the repo, and the README meets every listing requirement.
