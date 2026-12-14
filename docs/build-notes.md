# Purrfolio Recap: build notes for Claude Code

Living notes. Each section is a decision Foxy made while finalising the UI on 8 Dec 2026. The designs are on the canvas "Purrfolio Recap: all screens", one page with the whole flow and its arrows: https://claude.ai/artifact/TN2rzHoCXhwWKzCWJu2Baj#page-full . F02_* boards are the sample wallet, V02_* boards are the other cases of a rule.

## 0. What is fixed

- The look is 02 Night edition. Nothing else is built.
- Ground: Purr Ink #16131D. Text: Warm Milk #FFF8E7. Accents: Purr Gold #FFC857, Silver #C3CAD6 (Foxy, 8 Dec: it replaces Ear Pink everywhere, pink did not go with the gold), violet #7B5CD6 (only as the third colour in the DNA chart). Muted text #C9C1D2.
- Background glow (Foxy, 8 Dec): two soft radial glows that drift slowly. Screens of 2026 (opener to screen 8, and the end): a big gold glow top right (at 86% 26%, gold at 34% opacity fading out), a small silver one bottom left (at 8% 84%, 20%). Look back screens 9 to 11: the other way round, a big silver glow top right (40%) and a small gold one bottom left, because they are about the past.
- Fonts: Inter Tight (400, 500, 800, 900) and Instrument Serif italic.
- No small label row at the top of the story screens (Foxy, 8 Dec): no "Days on-chain", "Market mood" and so on, no "Screenshot to share", no "Private" lock label. The gold serif line sits right under the progress line (34 px gap). The brand bar "Purrfolio Recap | 2026/2027" on the opener, loading, intro, "Not much data", goal and end screens stays. Screen 4a ("the big question") stays as a pause before the DNA, like the pack on 8a.
- Less text (Foxy, 8 Dec): the data source corner says only "Data: Coingecko". No explanations above it, with one exception: 9b says "Data: Coingecko wallet PnL. Trades before 28 Apr 2022 are not counted." 4b keeps "Counted by trades, not by money". Nothing says "Powered by Helius" (1a is cut). No hint texts under charts ("The first square of your year lights up here.", "SOL price, Jan to Dec 2026", "average sell against average buy", "Counted from 28 Apr 2022" are all gone). The loading screen has no "Loading your 2026" line. The opener has no "Max 10 wallets" sentence (the button says "1 of 10"). The 8b type screen has no gold disc: the 214 days are already in the sentence and the first row.
- Small quiet texts are regular weight, not bold (Foxy, 8 Dec): the data source text in the bottom right corner ("Data: Coingecko" and the line above it) is 12 px, weight 400, colour #9A93A6. Month names under a chart (Jan, Apr, Jul, Oct, Dec) are the same: 12 px, 400, #9A93A6, sentence case, no letter spacing. Chart labels on 2a ("one square per day") and other small chart texts are 12 px, 400, #C9C1D2 unless section 14 says otherwise.
- Every story screen has the same order: thin progress line, one gold serif line, one giant number or word, one gold disc with a second fact (not on 2a and 2b since 9 Dec), one chart at the bottom, footer with the round swipe arrow on the left and the data source on the right.
- Motion: the serif line appears word by word, the giant number rises and counts up, the disc pops in and then floats, bars and lines grow. Every chart part has an entrance (Foxy, 9 Dec, many boards had lost it): bars grow up, rows and cards pop in (scale from 30% and fade), lines draw in, slices pop one after another. All of it is opacity, translate and scale with delays plus a number timer (Reanimated).
- The opener file F02_Open was edited by Foxy in the canvas. Use his version (serif line "powered by Coingecko").
- Text under the big number is always Instrument Serif italic (Foxy, 9 Dec): a white serif line, then the gold serif warm line. No Inter body text there. Crypto age: "on average" + warm line; You were early: "from 3,100 holders to 41,000"; 4a: "What is your investor DNA?" in white serif.
- Tickers always carry the $ sign everywhere (Foxy, 9 Dec): $JUP, $BONK, $SOL, $ORBT, also in big words, on the card, in the type lines and in the goal choices ("Stake $SOL"). A token name shown big is always gold, numbers shown big are white.
- "Data: Coingecko" only on parts that show data (Foxy, 9 Dec): not on 3a (the question), 4a (the big question), 8a (the pack) and 9a (what a year).
- "powered by Coingecko" is APPROVED (Foxy, 9 Dec 2026). Use exactly this wording where we name Coingecko as the source of the recap; do not invent other Coingecko taglines.

### Screen list (order of 9 Dec: 9 steps on the progress line)

On the canvas every part is one board in the flow. The "cover" files are the live boards (row "Live versions") that play all parts of one screen. The board names keep their old numbers (11 is now step 4, and so on) so nothing gets mixed up while we design; the Step column is the real order.

| Step | Board names | Screen | Parts inside it | Canvas files |
|---|---|---|---|---|
| 0 | 0 | Opener | sign in, add wallets | F02_Open |
| 0a | 0a | Loading / Not enough data | lines while the data loads; the gate (section 12) | F02_Load, F02_Empty |
| 0b | 0b | Intro | greeting, filler with the Start button | F02_Intro |
| 1 | 1b | First trade | one part (the year tape 1a is cut, Coingecko has no trades before 28 Apr 2022) | F02_First |
| 2 | 2a, 2b | Your activity | Days on-chain with the busiest day (2c is now inside 2a, Foxy 9 Dec), then Market mood | F02_Heat, parts F02_HeatA, F02_Mood |
| 3 | 3a, 3b | Quick guess | Question, then Most traded with top four | F02_Guess, parts F02_GuessA, F02_Top |
| 4 | 7 | Longest hold | one part (Foxy, 9 Dec: right after 3b, "What loyalty!" leads into "the one you did not let go"; since 14 Dec that line is "your longest hold", section 29) | F02_Held |
| 5 | 11 | Crypto age | one part, now with the 2026 glow (big gold top right, small silver bottom left) | F02_Age |
| 6 | 4a, 4b | 2026 DNA | The big question, then the DNA reveal | F02_DNA, parts F02_DNAa, F02_DNAb |
| 7 | 5 | You were early | one part | F02_Early |
| 8 | 6 | Still standing | one part | F02_Standing |
| 9 | 8a, 8c | Your type on your card | the pack, then your card with your type as its title (sections 7 and 15). 8b and 8c are one card since 9 Dec | F02_Type, parts F02_TypeQ, then F02_TypeA (Diamond Paw) or one of the V02_Type_* cards |
| parked | 9a, 10 | The look back | NOT in the app now (Foxy, 9 Dec): the boards moved to canvas page 2. The flow goes from the card straight to the goal. Section 9 stays as the spec in case it comes back | page 2: F02_Past, F02_PastA, F02_VsLast and the V02_Vs* boards |
| end | End | Goal and Purrfolio | Goal for 2027, then the Purrfolio slide | F02_Next, parts F02_GoalA, F02_Promise |
| extra | | Share sheet | opens after a screenshot | F02_Share |

Cut on 8 Dec: 1a Year on-chain (the year tape, also its first year case), 3c JUP in numbers, 9b Result since first trade (its number moved to screen 10, then dropped with HERO 1 on 9 Dec). Merged on 9 Dec: 2c Loudest day went into 2a (board F02_Loudest is gone).

## 1. Sharing: no buttons, a screenshot opens the share sheet

Decision: there is no share button on any screen. Sharing works like Spotify Wrapped: when the user takes a screenshot, the app notices and a share sheet slides up from the bottom.

### Behaviour
1. The user takes a screenshot while a story is on screen.
2. A short white flash, the story dims, the sheet slides up (about 0.5 s).
3. The story stops auto-advancing while the sheet is open.
4. Swipe down or tap outside closes the sheet and the story continues.

### How to detect the screenshot
- Library: `expo-screen-capture`, `addScreenshotListener(listener)` or the `useScreenshotListener` hook. The listener gets no arguments, so the app must know which story and which part is on screen.
- Android 14 and newer: no runtime permission is needed. It uses the system screenshot detection API with the install-time permission `DETECT_SCREEN_CAPTURE`.
- Seeker runs Android 16 (update MR7, March 2026), so this path applies.
- Do not add `READ_MEDIA_IMAGES`. On Android 13 or lower the listener would need it, and Google Play limits that permission. On those devices the feature is simply off.
- Limits: only screenshots made with the hardware buttons are detected, and only while the app is in the foreground. Screenshots made with adb or test tools are not detected. Test on the real phone with the buttons.

Sources: https://docs.expo.dev/versions/latest/sdk/screen-capture/ , https://developer.android.com/about/versions/14/features/screenshot-detection , https://docs.solanamobile.com/seeker/release-notes/mr7

### What gets shared
- Not the raw screenshot. The app draws its own clean share card for the part that was on screen and shares that image. The user's own screenshot stays in the gallery untouched.
- Render the card off screen at 1080 x 1920 and capture it (for example `react-native-view-shot`). Share it with the Android share menu (for example `expo-sharing` or `react-native-share`).
- **The card carries what the user saw in the app (Foxy, 10 Dec).** The part that was on screen is drawn once more in its end state: its gold line, its number, its disc, its chart or its cards, its warm line. Nothing moves. It is drawn on the 390 wide board, 9:16 tall, and sized to the image; the top room is a little smaller than on screen because no settings button stands there. Footer: "Purrfolio Recap" on the left and "Powered by Coingecko" on the right. Two changes to the words: the gold line and the white serif line go into the user's own voice ("you kept coming back to" becomes "I kept coming back to", "of your active days" becomes "of my active days"); the warm line and the small notes stay as the cat said them. A token picked by a tap (top list, DNA month, a dot) is not carried over: the card shows the part as it first comes. The year card keeps its own card (section 7). The questions and the pack have no card. Before 10 Dec every part had one plain look (label "My 2026 on Solana", gold line, giant word or number, one serif line).

### Share card rules (privacy)
A share card shows what its story part shows, percentages included (Foxy, 10 Dec: "forget that rule, it carries what the user sees in the app"; before, a card never showed a percent). It still never shows amounts of money, wallet addresses or .sol and .skr names: no story part shows them, and a new part that did could not be shared as it is.
- Exact dates and times ARE shown, like Spotify (Foxy, 8 Dec).
- Market mood and DNA: the card carries the gauge and the bars with their percent, as on screen.
- Counts that are not money are fine (143 days, 31 of 48, 214 days).

### Sheet content
- Grabber on top.
- The share card preview.
- One row of targets: Save, X, Telegram, Copy link, More. "More" opens the Android share menu. There is no contacts row.

### Copy link
- It copies the link to the launch post on X. That post does not exist yet. Keep the link as one config value (`SHARE_LINK`) and fill it in after launch.
- Why not the dApp Store: the store only offers an in-phone deep link, `solanadappstore://details?id=<package_name>`. It opens the listing on a device that has the dApp Store (a Seeker), but it is not a web link, so it is not clickable in a post on X or on a phone without the store. It also only works once the app is published. It can still be used inside the app, for example for "update the app".

Source: https://docs.solanamobile.com/dapp-store/link-to-dapp-listing-page

### Where the sheet does not open
Opener, loading, the "Not much data" screen, intro, quick guess (the question), the DNA question, the pack screen 8a, "What a year", the goal screen and the Purrfolio slide. A screenshot there does nothing.

### Hint
No hint on the screens (Foxy, 8 Dec: the small label row is gone, also "Screenshot to share"). People find the share sheet by taking a screenshot.

## 2. Screens with several parts (one screen load, fade out and in)

Decision (Foxy, 8 Dec): boards that sit under each other on the canvas are ONE screen, like one Spotify Wrapped story. Do not build them as separate slides.

Decision (Foxy, 8 Dec, final): the user controls everything. The recap is a vertical feed like a social app.

- Swipe up = the next part. Swipe down = one part back. After the last part of a screen the same swipe goes to the next screen. Built 10 Dec: the system back is one part back too (on the promise: back to the goal). Quick swipes all count: a swipe made while a part leaves is one more part, but the pack is never passed unopened.
- Nothing moves on by itself. Two exceptions: the loading screen goes to the intro when the data is ready, and on 8a your card (8c, titled with your type) shows by itself after the pack is ripped open (section 11).
- A round next arrow sits in the bottom LEFT corner of every story part (Foxy, 8 Dec; this look 10 Dec). One shared component (`mobile/components/recap/next-arrow.tsx`). A 48 px circle of dark smoked glass: fill rgba(12,10,18,0.42) over a background blur of about 14 (expo-blur, tint dark). A 1 px Warm Milk (#FFF8E7) ring at 40% on the inner edge of the same circle, so glass and ring have exactly the same outline. No separate border, no top highlight, no drop shadow. Inside: a thin Warm Milk arrow down with a stem (23 px, stroke 1.6, round caps). No motion: it does not nudge. Pressed: the glass is a little lighter (rgba(40,36,52,0.6)) and the circle scales to 95%. Touch area at least 48 x 48. A tap on it does the same as a swipe up. Built 10 Dec: the blur reads the ground of the app (ink and the two lights), which is all that ever lies under the arrow. Measured on the Seeker in the release build, story of ten parts, two runs each: with the blur the median frame is 12 ms (old arrow 10 to 11 ms), the slowest tenth 15 to 16 ms (the same), the slowest hundredth 38 ms (36 ms). The blur can be switched off with `BLUR` in that file; then only the fill is drawn. It replaces the old "Next" pill. The data source text moves to the bottom right, right aligned.
- The change between parts: in two steps (Foxy, 10 Dec): the old part fades out and moves up about 28 px (0.2 s), then the new part is built and fades in from about 28 px below (about 0.42 s) and plays its own entrance (serif line, number, disc, chart). Going back runs the other way.
- Quick guess: a tap on a token answers. A swipe or the arrow skips the guess. Goal screen: "Set my goal" moves on. Intro: the Start button moves on.
- On the canvas the live boards (row "Live versions") play the parts of one screen: tap or drag up for the next part, drag down for the one before. They loop on the canvas, in the app the last part leads to the next screen.

## 3. Progress column

Foxy, 10 Dec: the progress is a vertical column on the right edge, because the recap moves up and down. It replaces the horizontal progress line on top of the story screens. Where older notes below say "progress line", they mean this column; the 3 px of room the line had on top are kept empty, so the gold serif line and everything under it stay where they were.

- One bar per screen that shows, 9 at most (see the screen list; the card is bar 9 of 9). A skipped screen (section 12) takes its bar away.
- Place: 9 px from the right edge of the screen, centred on the height of the screen, above the content. It takes no touches.
- Each bar is 3 px wide and 12 px tall, 5 px apart, with fully rounded ends. Done: Warm Milk #FFF8E7. To come: Warm Milk at 22%.
- The bar of the screen on show is longer, 26 px, with a soft milk glow (radius 8, milk at 35%). Its track is milk at 22% and the fill grows inside it from top to bottom.
- The fill is a loading bar for the motion of the part on show: it grows at an even pace from where the part before it ended to where this part ends, in the time the motion of that part takes, and is full when the last thing of the part has come in. On a screen with several parts it fills in equal pieces (1 of 2, 2 of 2). Nothing moves on when it is full. A part that is shown again (swipe back) fills again. With reduced motion it is full at once and the bars change size at once. Built 10 Dec: the times are Claude's, read from the motion of each part (`MOTION_MS` in `mobile/app/story.tsx`): first trade 2.5 s, days 2.2 s, mood 2.5 s, quick guess 1.6 s, top token 1.9 s, longest hold 1.7 s, taste age 1.9 s, DNA question 1.3 s, DNA 1.7 s, early 2.1 s, still standing 3.2 s, pack 2.3 s, card 1.5 s. On the two questions and the pack the step fills to its half and waits there for the answer or the tap.
- When the step changes the old bar shrinks back to 12 px and the new one grows to 26 px (0.35 s, ease out), so the column keeps its height and does not jump.
- The opener, the intro and the end screen (goal, Purrfolio slide) have no column.
- Built and checked on the Seeker on 10 Dec, every story screen. Nothing is covered. Close neighbours Foxy saw on a mock and chose to leave as they are ("leave the discs"): the gold disc on the longest hold stands about 2 px from the upper bars and the one on the DNA screen about 4 px; on the early screen the chart line runs to the edge under the two lowest bars. The music record is far above the column.

## 4. Intro (between the opener and screen 1)

- After sign in the opener fades into the intro. Copy: gold serif line "2026 was a rollercoaster", big line "But you made it through."
- The gold line is the SOL price in 2026 from Coingecko, drawn as a rollercoaster track. A dot rides along it from January to December. The label at the end of the line is "$SOL" (Foxy, 9 Dec: it replaces "YOU MADE IT", which only repeated the headline).
- The Start button is on this screen. No other screen has a Start button. Under it, centred: "Data: Coingecko" (12 px, regular, #9A93A6), not above the button (Foxy, 9 Dec).
- Before the intro comes the loading screen (section 11): the wallet data loads there, the intro shows when it is ready.
- Greeting above the gold serif line: "gm, <.skr name>" (the wallet's Seeker ID name). No .skr name: the short address. No line under the big text (Foxy, 9 Dec: "Only one wallet had this exact year. Yours." is gone).

## 5. Year tape: cut (Foxy, 8 Dec)

Coingecko wallet trades only start on 28 Apr 2022, so a tape back to 2020 would promise data we do not have. Screen 1 is only the first trade of 2026. No screen says "Powered by Helius" any more. The .skr name lookup on the intro still needs a Solana RPC from the backend.

## 6. JUP in numbers: cut (Foxy, 8 Dec)

Screen 3 has two parts now: the question, then Most traded (3b) with "What loyalty!". There is no third part about the top token. The progress step of screen 3 fills in halves.

## 7. Your card (8c): the share card (Foxy, 8 Dec)

Motion (Foxy, 9 Dec): the card stays in place but tilts in 3D. It follows the phone tilt (gyroscope, expo-sensors DeviceMotion or the deviceorientation angles, baseline = the angle when the card appears, about 0.5 degree of card per degree of phone, max about 14 degrees) and the finger when the card is held (tilts toward the touch point, springs back on release). A soft light spot moves over the card with the tilt and the shadow shifts the other way. No sensor: a slow idle sway. A drag on the card must not count as a swipe to the next screen. Changed 10 Dec after Foxy found the card stuck in one pose on the phone: the idle sway runs ONLY without a sensor (it ran always and hid what the phone did). The angle the phone tilt counts from is the angle when the card appears, but it moves along in two cases so the card is never stuck at its 14 degree stop (Claude's choice): when the phone turns further than the card can show, and slowly (about 4 s) while the phone is held still at a new angle, so the card is flat again and any new move shows. The finger: the touch point is taken on the screen against the measured place of the card; the point a touch reports inside the card counts from the word or number under the finger and jumped, so the card did not follow the finger. **Changed again 10 Dec, this replaces all of the above about the phone's sensor (Foxy: the sensor still did not move the card on his Seeker, "do it without the gyroscope").** The card floats by itself: it turns slowly as if the phone were turned in the hand, two slow waves of different length (up and down 4 degrees in 6.2 s, left and right 7 degrees in 8.6 s), coming in softly 0.7 s after the card popped in. The phone's motion sensor is not read any more and `expo-sensors` is out of the app. A finger on the card stops the float where it is and turns the card from there: a drag to the side turns it left and right, a drag up or down tips it (0.16 degree per point of drag, 22 degrees at most). On release the card springs back and the float goes on from where it stopped. With reduced motion there is no float; the finger still turns the card. The light spot moves with the turn as before.
8c is now the card Foxy picked (canvas page "Share card iterations", card 5 with DNA 5A). In the flow: progress line, gold serif line "my 2026 on Solana" above the card, then the card: dark card with a thin gold edge, the type name in two lines (second line gold), "2026 DNA" with ONE pill cut into colours (top three groups in gold, silver, violet, then "Other" dark) with the group name inside each piece (width follows the share but the word always fits, no percentages), a thin line, then six stats in two columns: Trades, Tokens traded, Most traded (gold), Most active on, First trade, Busiest month. "Most active on" replaced "Longest hold" (Foxy, 9 Dec): the mood of the Fear & Greed band with the most active days, the same number as on 2b, written as "<Mood> days" (sample "Greed days"). Long values ("Neutral days", "Extreme greed days") shrink the font so they stay on one row. Under 10 active days (2b is skipped) the row shows "Longest hold" as before. Footer: swipe arrow left, "Data: Coingecko" right.
- The image that gets shared is the same card with the "PURRFOLIO RECAP" pill in the top left corner instead of the progress line, and "Get yours: Purrfolio Recap on the dApp Store" plus "Data: Coingecko" at the bottom (board C07_dna_segment). No logo, no year label, no warm line.
- Type and DNA follow the wallet (section 15 and the DNA table).

## 8. Goal for 2027 (end screen, first part)

- Question: "What is your goal for 2027?" Six choices, one can be picked (Foxy, 9 Dec, with Stake $SKR added on 10 Dec): Stake $SKR, Fewer memecoins, Try DeFi, Fewer night trades, Stake $SOL, and "Other" (pencil icon). "Hold at least 6 months" and "Beat just holding $SOL" are gone. Nothing is picked when the screen opens (Foxy, 10 Dec): the choice is the user's, and the main button is off until one is picked. Since the seal (10 Dec, later) this also holds when a goal was set before: it is not picked again, because a seal is for good and one tap on a picked goal should not be enough. Words typed under "Other" before are kept in its field. The boards still show five choices without Stake $SKR, one of them picked, and "Other" over the full width; with six choices "Other" is the last chip of the third row.
- Other: a tap opens a text field under the chips (Instrument Serif italic, gold, placeholder "Write your own goal", counter "N / 6 words" under it with "Your own words" on the left). Up to 6 words and 48 characters, a word up to 16 characters; typing more is cut off. A filter (Foxy, 10 Dec) lets through only letters, spaces and $ ' ! ? , - so the share image cannot carry an amount in digits, a percentage, a wallet address, a .sol or .skr name or a link. A number up to 99 that stands alone becomes a word ("Hold 6 months" shows as "Hold six months"); longer numbers and digits next to letters or signs are taken out. When the filter takes something out, the note under the field says "Letters and numbers up to 99 only". The filter runs while typing, before the goal is stored and when it is read back. The goal leaves the phone only when the user seals it onchain (section 8b). An empty field shows "My own goal" on the promise slide. The own goal is shown on the Purrfolio slide and the share card like any other goal. Boards: F02_GoalA, V02_GoalOther, live F02_Next (the field works there).
- Under the question one small line: "Next year we check if you kept it." The picked goal is not repeated under the buttons (Foxy, 8 Dec).
- "Set my goal" (since 10 Dec "Seal it onchain" or "Just set my goal", section 8b) fades to the Purrfolio slide. It shows the goal as "Your promise" with the copy "Purrfolio helps you keep it and stay disciplined." (Foxy, 8 Dec: shorter)
- Store the goal on the device. It is added to the share card. Next year's recap can say if it was kept.
- The goals are the user's own choice. The app gives no advice and no numbers to hit.
- Not decided: passing the goal into the Purrfolio app when "Open Purrfolio" is tapped.

## 8b. Seal it onchain (Foxy, 10 Dec)

The goal can be written on Solana as a public note that the user's wallet signs. Our backend pays the fee. Code: `backend/src/seal.ts`, `backend/src/solana.ts`, `mobile/features/recap/seal.ts`, `seal-flow.ts`, `mobile/components/recap/seal-button.tsx`, `mobile/app/end.tsx`.

**Goal screen.**
- The main button is gold: "Seal it onchain" with a small seal icon, the size of the milk pill (58 high). Off until a goal is picked.
- Under it, 12 px, #9A93A6, centred: "Your goal goes publicly on Solana for anyone to see and can't be deleted. The fee is on us."
- Under that the text button "Just set my goal": sets the goal on the phone without sealing and goes on.
- While the wallet is open: the button is smoked glass (the glass of the next arrow) with a pulsing gold dot and "Check your wallet". The line under it: "Approve it there. It only writes a note, no tokens move." The choices, the field, "Just set my goal", back and the swipe down are off until the wallet is done.
- Errors stay on the goal screen, one silver line (#C3CAD6, 13 px, weight 800) above the button; the button and "Just set my goal" stay. Wallet closed or declined: "You closed your wallet. Your goal is not sealed yet." Send or network error: "That did not go through. Nothing was sent, try again."
- Claude's additions, not confirmed by Foxy: (a) after the wallet is done and until Solana confirms (a few seconds) the glass button says "Sealing your goal"; (b) a wallet that used up its ten tries: "No tries left for this wallet. You can still just set your goal."; (c) the wallet said it sent the transaction but for two minutes nobody could say whether it landed: "Solana has not answered yet. Tap again in a moment." (the next tap looks at that transaction first and makes no second one if it landed); (d) with a sealed goal the screen opens on the Purrfolio slide with that goal and the goal screen is not shown again (see "One seal per wallet"); (e) when the server cannot seal (no fee payer key, or a server from before this feature) the screen is as before: one milk button "Set my goal" and no word about a seal on either slide.
- When our fee payer is out of SOL (Foxy, 10 Dec: have a state ready for the user): the server signs nothing and says so, the wallet does not open, and the silver line says "We can't cover the fee right now. Set your goal and seal it later." (wording by Claude). The button and "Just set my goal" stay, and no try is used up. The server log warns when the fee payer has under about 500 seals left and when it is empty.

**Purrfolio slide** (no seal badge next to the promise).
- Sealed: Mittens says "I will be watching." Above "Open Purrfolio" one line: "Sealed on Solana" (13 px, weight 800, milk) and a gold underlined "View transaction" that opens the transaction on explorer.solana.com.
- Not sealed: Mittens says "A promise you only say is easier to break than one that's written down." Above "Open Purrfolio", quiet 12 px: "Not sealed this time. Go back and seal it, and Purrfolio will keep an eye on it."

**One seal per wallet (Foxy, 10 Dec).** A wallet can seal one goal, for good. The server prepares no second transaction for a wallet that has a promise. In the app the sealed goal is the promise from then on: the end screen opens on the Purrfolio slide with it ("Sealed on Solana", "View transaction"), back and the swipe down leave to the story, and the goal on the phone (for the share card) is set to the sealed one, also on a phone that never saw the seal being made. Claude's reading of "only one": the goal screen is not shown again after a seal. Not confirmed by Foxy.

**The transaction.**
- One legacy transaction with one Memo instruction (program `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`). Text: "Purrfolio Recap 2026 | goal: <goal>". Accounts: our fee payer (signs and pays), the signed in wallet (signs, read only), the Memo program. No $SOL and no token moves, nothing is approved. Fee: 10,000 lamports (two signatures), no priority fee.
- Flow: the app asks the backend (`POST /seal/prepare` with the goal and the id of its finished recap). The backend builds the transaction with a fresh blockhash, signs it as fee payer and returns it with a ticket. The app passes the bytes unchanged to the wallet with Seeker Connect `signAndSendTransactions`. The wallet adds its signature and sends it. The app then asks `POST /seal/confirm` with the ticket until the backend says sealed, failed or expired.
- The backend never trusts the app about the outcome. The name of a transaction on Solana is its first signature, which is our fee payer's: the backend knows it before the wallet opens and looks it up itself (`getSignatureStatuses`). A confirmed transaction with that name can only be the one the backend built.
- If a wallet changes the transaction (adds a priority fee, swaps the blockhash), our fee payer signature breaks and the send fails with "That did not go through." This is not worked around: tell Foxy first. The other way would be `signTransactions` in the wallet and sending from the backend.
- The transaction is built by hand on `node:crypto`, with no Solana library on the backend. A test reads it back byte by byte, and it was read back once with `@solana/kit` (the app's library): legacy, header 2 1 1, three accounts, one instruction, the fee payer's signature valid, 305 bytes.

**Safety of the fee payer.**
- Its private key is only in the backend's environment variable `SEAL_FEE_PAYER_KEY`. Never in the app, the repo or a log. Without the key sealing is off and everything else works.
- Which wallet (Foxy, 10 Dec): the wallet Purrfolio already shares, which holds some $SOL. Claude advised a wallet of its own with a small balance; Foxy picked the shared one. Seals spend from it one fee at a time (10,000 lamports), nothing else can be taken through this backend. Under about 0.0009 SOL (the minimum an account on Solana must keep, plus two fees) sealing turns itself off.
- The key signs only what `FeePayer.memoTransaction` builds. No request can hand the backend bytes to sign: a request carries only the goal text and the recap id.
- The goal passes the same filter as in the app, on the server again: letters, single spaces and $ ' ! ? , - only, 6 words, 48 characters. No digits, dots or slashes, so no amounts, links, names or addresses. Anything else is refused, not repaired.
- Only the signed in wallet (it proved itself with a signature at sign in), and only with a finished recap of its own.
- Limits (Foxy, 10 Dec): one sealed goal per wallet, for good. No cap for all wallets together: sealing runs as long as the fee payer has SOL. On top of that, by Claude, ten tries per wallet for good: a try is a transaction handed to the wallet (a closed wallet or a failed send uses one, a server that could not build one does not). So one wallet can never cost more than ten fees, 0.0001 SOL, even if it never asks for a confirmation. Tries are counted in the database under a lock before the Solana node is asked anything. If two transactions of one wallet land, the first one confirmed is the promise.
- The ticket is signed by the server (HMAC with a key derived from the session secret), bound to the wallet, the goal and the transaction, and good for 15 minutes.
- Logs: outcomes only. No wallet address, no goal text, no signature.
- Not there: a list of rude words. A user can seal any six clean words, and our fee payer signs that transaction too, in public and for good. Open point for Foxy, together with the rude-word list for the own goal.

**Saving.**
- Supabase table `promises`: wallet, year (2026, the year of the recap), goal, signature, created_at. Primary key wallet and year: the first seal of a wallet stays, a row is never written over (Foxy's first spec said a new seal replaces the old one; "one seal per wallet" took its place on 10 Dec). Written only after the transaction is confirmed. Table `seal_tries` holds the tries of each wallet. Both are in `backend/supabase/schema.sql`, with row level security on and no policies, like the other tables.
- Readable by wallet address in the backend (`Seals.read`). The app gets its own promise from `GET /seal`. Next year Purrfolio finds the promise by the wallet and checks the signature onchain.
- The goal on the phone (for the share card) is set when the seal is confirmed, or by "Just set my goal".

**Solana RPC.** Used by the backend for the seal (`getLatestBlockhash`, `getBalance` of the fee payer, `getSignatureStatuses`, `getBlockHeight`) and, since 13 Dec, for the Seeker Genesis Token at sign in (`getTokenAccountsByOwner`, `getMultipleAccounts`, section 20). `SOLANA_MAINNET_RPC_URL` is Helius (named on the privacy page as the Solana node provider); empty means the public node, a fallback only. The node's address carries the Helius API key, so no error or log line names it. Coingecko stays the only source of market and wallet data.

**Development previews** (development build only, no wallet and no server): `/end?preview=seal`, `wallet`, `sealing`, `closed`, `failed`, `limit`, `empty`, `slow`, `sealed`, `unsealed`.

**Seen on the Seeker (10 Dec, live server, Seed Vault wallet).** Closing the wallet sheet does not answer "cancelled": Seeker Connect answers `session-closed`. The same answer can come when a session breaks after the wallet sent the transaction. So the app asks the backend for about 2 s whether the transaction landed (the button stays on "Check your wallet"), and with nothing on Solana it says "You closed your wallet. Your goal is not sealed yet." The ticket is kept, so the next tap, or "Just set my goal", looks once more before anything new is made. Other wallet errors say "That did not go through. Nothing was sent, try again."

**First real seal (10 Dec, 16:41 UTC, Foxy's wallet, Seed Vault wallet, mainnet).** The wallet showed "No change" and "Network fee 0 SOL" and left the transaction as the backend made it: our fee payer signature held, nothing had to be worked around. The explorer shows success, finalized, a legacy transaction of 310 bytes, the fee of 0.00001 SOL taken from the fee payer, the user's wallet as the second signer with no change, and the memo "Purrfolio Recap 2026 | goal: Fewer memecoins". The app went on to "Sealed on Solana" and "View transaction" opened the explorer. One thing seen on the way: a wallet sheet left open for more than about a minute ends with the wallet's own "Blockhash expired" message; closing it and tapping again works.

**Who can seal.** Only the signed in wallet: it is the one that can sign. Pasted addresses are public data without a signature, so nothing is ever sealed for them. A user who signed in and took the signed in wallet out of the recap still seals with the signed in wallet. Today nobody gets a recap without signing in; if a recap for any public address comes (to-do), a user without a sign in sees "Set my goal" only.

**Not tested yet, needs Foxy:** a real seal with the Seed Vault wallet and with the Fake Wallet, closing the wallet, airplane mode during sending. With one seal per wallet the order matters: close the wallet and airplane mode first, the real seal last. They need the fee payer wallet, its key on Vercel, the two tables in Supabase and a deploy.

## 9. This year vs the past (screen 10)

Parked (Foxy, 9 Dec): screens 9a and 10 are out of the flow and sit on canvas page 2. Do not build them for this release unless Foxy brings them back. An idea for bringing the past back as a small "compare" button on 2a, 2b and DNA is on page 2 (boards C40 to C42).

Decision (Foxy, 9 Dec): HERO 1 from page 2 (board C32_s10_word) is the screen. The old "2×" number, the gold disc, the longest hold and the result row are gone.
- Top to bottom: gold serif line "this year vs the past", ONE big gold word, the serif line "compared to <year>" (Foxy, 9 Dec: works for all four words, "focused than" was wrong English), two tiles (Trades and Tokens traded, 2026 against the picked year), "Market mood on your days" with two small Fear & Greed gauges (picked year left, 2026 right, colours by slice size as in section 14), "Your taste" with two DNA pills (2026 above the picked year), and the year chips at the bottom. The parts are spread evenly over the screen.
- The word, from trades and tokens against the picked year:

| Word | When |
|---|---|
| FOCUSED | over 20% more trades and fewer tokens |
| LOUDER | over 20% more trades and as many tokens or more |
| CALMER | over 20% fewer trades |
| STEADY | trades within 20% |

- Why a word and not "2×" (Foxy asked, 9 Dec): one word reads as a verdict on how you changed, it is personal and easy to share, like the type on the card. The numbers stay in the tiles. It needs no extra calls (trades and tokens per year are loaded anyway). The words are kind on purpose: none may read as a telling off, and none hints at money or advice. BUSIER and CHILLER were offered as other words, not chosen.
- The year chips are folded (Foxy, 9 Dec): the screen shows ONE gold button on the RIGHT with a small arrow pointing left and then the picked year ("‹ 2025"), because the row rolls out to the left. A tap rolls the row out to the left: the picked button keeps its size and place, the arrow folds away, the other years grow from 0 to the same width one after another (0.55 s, easing out, 50 ms apart) and fade in a little after. On a pick the chosen year turns gold, the others fade out fast and shrink, and the chosen one slides back to the right edge. A tap on a year picks it, the data changes and the row folds back into one button with that year. A tap on the picked year while open just folds it back.
- Chips: one per earlier year with 10 or more trades, from the first trade year up to 2025, never before 2022 (Coingecko trades start 28 Apr 2022). The picked chip is filled gold, the others are outlined. 2025 is picked first (or the latest year that has a chip). A tap changes the word, "compared to <year>", the second number in both tiles, the left gauge and the lower pill.
- Data: Coingecko wallet trades per year (30 day windows like 2026, about 12 calls per year), token categories for the taste pills, the Fear & Greed chart for the gauges. Load 2025 with the rest of the recap and an older year only when its chip is tapped.
- Taste colours (Foxy, 9 Dec): the 2026 groups keep the colours they have on the DNA screen and the card (gold, silver, violet by rank). In the picked year the same group keeps the same colour; a group that is not in the 2026 top three gets grey #8F8899, then cream #E8DDC6, then #5E5670. Two groups never share a colour.
- Fewer than 10 active days in the picked year: that year's gauge is hidden. No earlier year with 10 or more trades: the screen is skipped.
- The share card carries the % on the gauges, as on screen (Foxy, 10 Dec; before it left them out).
- On the canvas: F02_VsLast (FOCUSED) works with taps, V02_VsBusy (LOUDER), V02_VsGrass (CALMER) and V02_VsSteady (STEADY) show the other words with 2025 picked. The gray note x_vs explains the screen.

## 9b. Later, not in this release

- **Compare with a friend.** Foxy, 8 Dec: after launch. It runs the same recap for a second address, doubles the API calls per session, and a .sol name needs a name lookup that Coingecko does not have.
- Passing the 2027 goal into the Purrfolio app.

## 9c. Warm lines

Decided and built on 8 Dec. See section 11.

## 10. Rules that always apply

- Never commit, expose or log API keys. Keys live only on the server side in env vars and in `.env.local`. A leaked key disqualifies the hackathon entry.
- The cat never says "sell". No suggested limit values. No financial advice.
- No "better than X% of wallets" lines.
- Data: Coingecko is the ONLY data source (Foxy, 8 Dec: pure Coingecko API, no Helius and no other fallback). Solana wallet trades in Coingecko start on 28 Apr 2022. Anything we cannot get from Coingecko is not shown. Crypto age says "Oldest" and "Youngest" (tokens you traded), not "you hold", because current balances would need another source.

## 11. Warm lines and the if / then rules (built 8 Dec)

Foxy wants the recap to feel personal, not only "here is data, here is data". A warm line is one short sentence under the number: gold Instrument Serif italic, about 25 px, it fades in last (about 1.1 s after the screen starts). Each line is picked by a rule from the wallet's own data. A case with no line shows no line: never invent one. No ranking against other wallets, no advice.

The canvas shows it as ONE flow, left to right, with arrows (Foxy, 8 Dec: one tree with all screens). Every board is one stop of the feed. Where a line depends on the data the flow fans out: the teal sticky QUESTION is what the app asks about the wallet, the sticky above each board is when that board shows, the board is the screen that wallet sees. The sample wallet's own case is the F02_* board, the other cases are V02_* boards. Orange stickies CONDITION are Foxy's lines and Claude's lines he kept. Pink stickies AI TIP are cases Claude added so that no wallet is left out and Foxy has not confirmed yet.

### Always shown

| Where | Line |
|---|---|
| 0a Loading | "Sniffing through your bags…", "Checking your picks…", "Licking the red candles clean…", "Knocking your bags off the table…", "Reading your trades…", "Almost there." (Foxy, 9 Dec) One line at a time, 2 s each, fade between them. No spinner. Foxy delivers low frame pictures of Mittens sniffing: they play in the dashed box while the lines change. When the recap is ready (Foxy, 10 Dec): Mittens sits and looks at you, the line says "Sniffed through everything. It's ready." for 1.5 s, then the cat and the line fade and lift away (0.5 s) and the intro comes. |
| 3b Most traded | "What loyalty!" (Foxy's text, the "a" dropped on 9 Dec), gold Instrument Serif italic like every warm line |
| 5 Early | "You saw it before the crowd did." |
| 8a | Gold line "we watched your whole year", then a gold gacha pack with "Who you really are." on it, and under it the small serif hint "tap the pack". See "The pack on 8a" below. |
| 8c Year card | "That was your 2026. Thank you for spending it on-chain." |
| End, Purrfolio slide | "See you in 2027." and a picture of Mittens sitting (Foxy delivers it) with the bubble "I will be watching. Quietly." |

### The pack on 8a (Foxy, 8 Dec, idea from the Spotify Wrapped video)

- 8a shows a gacha pack with the line "Who you really are." on it (Foxy, 8 Dec, final wording). It replaces the old plain text "Here is who you are." The pack is tilted 4 degrees and wiggles a little every few seconds so people see it can be tapped.
- The pack is a PICTURE plus real text. The picture is Foxy's blank flat pack (file `recap-pack.png`, 874 x 1416, transparent background, the pack standing straight, drawn in the flat style of Mittens and her room). It is shown 252 x 408 on the 390 wide screen. The app adds the tilt and a soft drop shadow.
- The text is set in code on top of the picture, in ink #16131D, positions for the 252 x 408 size: a dashed line across at 68 px from the top (the tear line), the labels "PURRFOLIO RECAP" (left) and "2026" (right) at 90 px, the big line "Who you / really / are." in Inter Tight 900, 50 px, line height 0.9, starting at 150 px, and the label "1 TYPE INSIDE" at 322 px. Labels are 10 px, weight 800, uppercase, letter spacing 0.1em.
- To rip it, draw the pack (picture and text) twice and clip one copy to the part above a jagged seam and the other to the part below it. The seam runs along the dashed tear line.
- A tap on the pack rips it: the top strip tears off along a jagged line and flies up to the right, the pack shakes, drops and fades, a short gold flash comes from the middle. About 1 s in all.
- Then your card (8c, titled with your type, section 7) shows BY ITSELF, with no second tap: it pops in from the middle of the screen (scale from about 0.6 to 1 and fade in, about 0.55 s). This is the second place where the app moves on by itself (the first is the loading screen).
- A swipe up or the round arrow on 8a does the same as a tap on the pack (Claude's assumption, so nobody gets stuck). Swipe down goes back as everywhere.
- Canvas: the board F02_TypeQ rips on a tap and then resets, the live board F02_Type plays the whole thing.

### Lines with a condition

| Screen | Condition | Line |
|---|---|---|
| 0b Intro greeting | wallet has a .skr name | "gm, <name>.skr" |
| | no .skr name (Claude's assumption) | "gm, <short address>" |
| 1a Year | first transaction before 2026 | "Still here." |
| | first transaction in 2026 | "Welcome in." (no tape) |
| 2a Days on-chain | under 75 days (Foxy, 10 Dec; 50 before) | "You touched a lot of grass." (Foxy, 9 Dec) |
| | 75 to 200 days | "You showed up. A lot." |
| | over 200 days | "Do you ever touch grass?" |
| 2b Market mood | most active days were Fear or Extreme Fear | "You show up when others hide. Brave." |
| | most were Greed or Extreme Greed | "You like a good party." |
| | most were Neutral | "No drama needed." (Foxy, 8 Dec) |
| 3a Quick guess | the person taps the right token | "You know yourself." |
| | the person taps a wrong token | "Even you did not see that coming." |
| | the person swipes on without a guess | no line |
| 4b DNA | see the group table below | one line per group |
| 6 Still standing | 60% or more of the picks still trade | "You pick survivors." |
| | 40 to 59% | "Half made it. That is still a lot in our world." (two lines, break after "Half made it.") |
| | under 40% | "You like moon shots?" |
| 7 Longest hold | 30 days or more | "Patience looks good on you." |
| | under 30 days | "Swing mode on?" (the gold serif line on top changes to "the longest you held on was") |
| 9b Result (private) | above +5% | "Nicely done." |
| | between -5% and +5% | "You broke even in a year like this. Not bad." |
| | below -5% | "Rough year. You are still here, and that counts!" |
| 11 Crypto age (warm line) | average launch year 2025 or later | "You like new things." |
| | 2024 | "You're right in the middle." (Foxy, 9 Dec) |
| | 2023 | "You trust the classics." |
| | 2022 or older | "You're a real OG." (Foxy, 9 Dec) |

Borders (proposed by Claude, confirmed by Foxy on 8 Dec): 60% and 40% on Still standing, plus and minus 5% on Result, 20% on Vs the past (the word), 35% for Mixed in the DNA.

The .skr greeting: every Seeker gets one .skr name, minted once per device, and it sits in ONE wallet account of the Seed Vault Wallet. So the connected wallet has no .skr name when the user signs in with another wallet app, or for the extra wallets he adds (up to 10). Look the name up with the package `@solana-mobile/skr-domain` (reverse lookup, address to name). Its `getSkrDomains` uses `getProgramAccounts`, which many RPC providers limit, so call it from the backend. No name found: greet with the short address. Source: https://docs.solanamobile.com/solana-mobile-stack/skr-domain

Note on 7: the data spec only counted holds of 30 days or more. With Foxy's line for short holds the screen now shows for everyone who held anything.

Note on 2b: the screen counts active days (buys and sells), so the fear line says "show up", not "buy" (Foxy, 8 Dec).

### Quick guess behaviour

Tap on a token: the right one turns gold, a wrong pick turns silver, the other fades. There is no "Tap to answer" label (Foxy removed it). One line appears, after about 1.1 s the answer part fades in (Foxy, 10 Dec: "a little sooner"; 1.7 s before). Shuffle the order of the three tokens in the app (on the canvas the right one is first).

### DNA groups

Coingecko has hundreds of categories and one token sits in several at once (also ecosystem and portfolio categories). So the app maps every token to exactly ONE of these nine groups. Take the first group in this order that matches the token's Coingecko categories. A token that matches none goes to "Other" and never gets a line. SOL, liquid staking tokens and stablecoins are left out before counting (data spec K5). Verify the exact Coingecko category names in Claude Code.

Decision (Foxy, 8 Dec, final): every group keeps its own line. He liked the lines Claude wrote (for example RWA). There is no basic line.

| Order | Group | Disc word | Line |
|---|---|---|---|
| 1 | Cat coins | Cats | "Purrfolio approves." (Foxy's edit) |
| 2 | AI agents | AI | "You bet on the future." |
| 3 | DePIN | DePIN | "You like things that exist." |
| 4 | Real world assets (also tokenized stocks) | RWA | "You like real things." (Foxy's edit) |
| 5 | Gaming | Games | "You are here to play." |
| 6 | DeFi | DeFi | "You read the docs." |
| 7 | Infrastructure (oracles, bridges) | Infra | "Someone has to like the pipes." |
| 8 | Big coins from other chains (wrapped BTC, ETH and so on) | Majors | "Old money, new chain." |
| 9 | Memecoins (any meme token that is not a cat coin, dog coins included) | Memes | "You came for the jokes." |
| | Mixed: the top group has under 35% of the trades | Mixed | "Why pick just one?" |

No Dog coins group (Foxy, 8 Dec): dog coins count as Memecoins. All 10 cases are drawn in the flow on the canvas (F02_DNAb for Memecoins, V02_DNA_* for the others).

The screen shows the three biggest groups and "Other" (Foxy, 9 Dec: one word everywhere, also in the legend). The gold disc says "TOP GROUP" and the group word (not "top type", the word type belongs to the card). The gold serif line on top is the eras line when the year had clear eras ("memes in spring, AI by autumn"), otherwise "most of your trades went to", and for Mixed "you tried a bit of everything". Since 14 Dec "most" needs half of the trades; from 35 to 49 percent the line is "your biggest group was" (section 29).

## 12. The look back, skipped screens and the "Not much data" gate (8 Dec)

### Order

Screens 1 to 8 are the year 2026. They end with screen 8: the pack "Who you really are.", the type, the year card. Then screen 9 opens the look back with a filler part: gold line "what a year!", big text "Now let's look further into the past." (Foxy's idea, wording polished by Claude), and under it a small white serif line (22 px): "Nobody loves looking back at old bags (especially the ones that faded), but we promise this one won't hurt." (Foxy, 9 Dec). After it: this year vs the past. Then the goal for 2027 and the Purrfolio slide.

### Screen 5 is optional

"You were early" shows only when a token fits the rule from the data spec (K7): a token the wallet bought itself in 2026 (not SOL, liquid staking tokens or stablecoins), 50 or more holders at the buy (keeps out snipers and bots), 1,000 or more today, holders grew 3 times or more, and the holder count did not fall after the buy (no rugs). How long the token was held does NOT matter (Foxy, 9 Dec: the 30 day rule is gone, the screen is about buying early, holding has its own screen). If several tokens fit, the biggest growth wins. No such token: the screen is skipped. Since 14 Dec the screen has three situations, $SKR and big coins from other chains never get it, and only a really early buy makes a Scout: section 29.

How to get the data without a cap (Foxy, 9 Dec: no limit of 5 tokens, it must be correct for everyone):
1. Only tokens that still trade are candidates (Foxy, 9 Dec, to save calls): the same check as screen 6 (Still standing), from `/onchain/networks/solana/tokens/multi` (50 tokens per call). A dead token never gets this screen.
2. For every candidate token read today's holder count from Coingecko Token Info (`/onchain/networks/solana/tokens/{address}/info`, field holders.count). Drop tokens under 1,000 holders.
3. For every token that is left, call the Historical Token Holders Chart (`/onchain/networks/solana/tokens/{address}/holders_chart?days=max`, pairs of timestamp and holder count, Analyst plan or higher) and read the count at the week of the buy.
4. Both answers go into the shared token cache (12 to 24 h), so a popular token like $JUP or $BONK is fetched once for all users, not once per wallet. The recap runs as a server job, so a big wallet just takes a little longer.
5. Long charts come in weekly points, so the screen shows rounded numbers ("about 3,100"), never "you were holder number 312".

### When a screen is skipped

Foxy asked for a minimum so a screen shows only when it makes sense. Foxy confirmed these numbers on 8 Dec, including the gate of 10 trades and 5 active days for the whole recap.

| Screen | Skipped when |
|---|---|
| 2b Market mood | under 10 active days |
| 2a busiest day part | the busiest day has under 3 trades: the hours chart and its line are hidden, the days and the heatmap still show |
| 3 Quick guess, most traded | under 3 different tokens, or the top token has under 3 trades |
| 4 DNA | under 5 tokens, or under 70% of the trades have a group |
| 5 You were early | no token fits (see above) |
| 6 Still standing | under 5 picks |
| 7 Longest hold | nothing was held for at least 1 day |
| 10 Vs the past | no earlier year with 10 or more trades |
| 11 Crypto age | under 3 tokens with a known launch date |

Always shown: 1 (year and first trade), 2a (days on-chain), 8 (type and year card), the end. The year card (8c) has six stats: trades, tokens traded, most traded, most active on, longest streak, busiest month (Foxy, 10 Dec: "Longest streak" took the place of "First trade"; it is the number of days of the longest hold screen, written "341 days"). Two stand-ins, both "First trade" with its date: the "Longest streak" place when the longest hold screen is skipped, and the "Most active on" place when the mood screen is skipped (under 10 active days). With both missing "First trade" stands twice, Foxy: that is fine. The shared image of the card shows the same six. It has no result row (Foxy, 8 Dec), because the result has its own private screen 9b after it. When all parts of a screen are skipped its step leaves the progress line.

### The "Not much data" gate (F02_Empty)

Under 10 trades or under 5 active days in 2026, counted over all added wallets together: no recap. After loading the app shows "Not much data for this wallet." (with more than one wallet: "these wallets"), one sentence that explains the minimum, and the button "Add more wallets", which goes back to the wallet list on the opener (max 10 wallets). No fake or demo data, ever.


## 13. Open points (8 Dec)

- **Storm days: removed everywhere (Foxy, 8 Dec).** No storm data is computed and nothing in the app says "storm". 2a has no silver squares and no storm footer, 2c no storm chip, the disc on 7 says "since <month>", the loading line is "Checking your picks…". The type **The Storm Sleeper is gone** from the type list. **The Diamond Paw** rule is now only "held a token that still trades for 180 days or more" (no storms). The sample wallet is The Diamond Paw: 8b says "you are the / DIAMOND / PAW", the sentence "You held JUP for 214 days and never let go.", 12 dots (one per month of 2026, the months the token was held are gold) with the small label "one dot per month", and two rows under "Why you got it": "214 days holding JUP" and "31/48 picks still trade". The year card title is "Diamond Paw". The type list is in section 15.
- **Music (Foxy, 8 Dec, built 10 Dec).** Two pieces of sound. While the loading screen (0a) runs: "Elevator music by Nassau of Lyrailie", looping. When the recap is ready and the line "Sniffed through everything. It's ready." comes (Foxy, 10 Dec; before: when the intro opens), the loading track fades out fast (0.3 s) and "Solana summer theme song by Maurice" starts; it plays to the end of the recap and loops (Claude's choice, the song is 36 s long; not confirmed by Foxy). The opener and the side screens are silent. Foxy sent both files and both names on 10 Dec. They are not from Suno as first planned. Rights (Foxy, 10 Dec): the elevator track only asks for a credit, by the description of its YouTube video; the credit is in the README and in the name the record shows. STILL OPEN: the Solana song waits for Maurice's approval. Until he agrees the audio is not pushed to the public repo and not released. The audio files are out of the open-source license of the repo, the README says where they come from. Tracks and names live in `mobile/features/music/tracks.ts`; a track without a file plays nothing and shows no record. In the background the music waits; muted, the player stops and other apps get their sound back. Idea for later, not now: a different song per DNA group.
- **Music indicator: a small spinning record (Foxy, 10 Dec, canvas page 2: C70 on 0a, C71 from 1b on; Foxy picked look B of three).** The disc is 30 px, only ink, milk and gold: black #0B0A0F with fine thin milk grooves like an LP (rings 0.5 px every 2.2 px at 10% opacity), a thin gold rim (1 px), a soft white shine in two opposite wedges (about 20% milk) so the spin shows, and a small milk label in the middle (10 px, centred exactly, no hole dot) with a 1.5 px gold ring around it. It turns once every 2.4 s while music plays. Place: top right, 17 px under the top of the screen content (just under the brand bar line on 0a and under the progress line on story screens), the same height on every screen. Tucked in it sits mostly off the right edge, only about 13 px of it shows (about a third of the white label). When a track starts it slides out (about 0.6 s) as a pill: ink background, thin gold border, "NOW PLAYING" (9 px, #C9C1D2, letter spacing 0.12em) and the song name (13 px, 700, milk), the disc on the right; after about 3 s it slides back in. A tap on the disc, out or tucked in, mutes the music: the disc stops and fades to 45%, the label says "MUTED". Another tap plays again. Remember the choice for the rest of the session. Claude's assumptions, not confirmed by Foxy: the record stays in place while screens and parts change (it does not slide with them), it is not on the opener, the loading track fades out in about 1 s when the intro opens and the Solana song starts, and a track without an audio file shows no record and plays nothing. Song names on the canvas ("Elevator Purrs", "Solana Song") are placeholders until Foxy sends the real ones. Reduced motion: no spin, no slide. Built 10 Dec (`mobile/components/recap/music-record.tsx`, drawn once above all screens): the song names are the real ones, so the pill is wider than on the boards; the pill also comes out for about 3 s after a tap, so "MUTED" or "NOW PLAYING" can be read; with reduced motion the pill only fades. Changed by Foxy on 10 Dec after trying it on the phone: the disc is shown at 36 px (16 px show when tucked in); on the screens with the brand bar (loading, intro, goal, end) the pill sits under the line of the bar so it does not cross it, on the story screens it stays 17 px under the progress line, and it glides between the two heights; the touch area is bigger (20 px to the left of the disc, 12 px above and below) so a finger at the edge of the screen hits it. The tap works in two steps (Foxy, 10 Dec, this replaces "a tap on the disc, out or tucked in, mutes"): a tap on the tucked record only brings the pill out for about 3 s and the music goes on; a tap on the record while the pill is out mutes or plays again. A screen reader mutes in one step. For the Solana song the pill comes out 0.35 s after the song starts, not at once (Foxy, 10 Dec; 1.3 s was tried first and was too long). Changed by Foxy on 10 Dec, later that day (this replaces "NOW PLAYING" above and the tuck on a change of screen built after the bug test): the pill has no "NOW PLAYING" line. The top line is the song name (13 px, 700, milk) and under it is "by <author>" (11 px, regular, #C9C1D2): "Elevator music" / "by Nassau of Lyrailie" and "Solana summer theme song" / "by Maurice". The pill stays out its full time (about 3.6 s with the slide) also when the screen changes meanwhile, so the Solana pill that comes out on the ready line is still out for about 1.5 s on the intro; there it lies over the end of a long "gm" name. Muted (Foxy, 10 Dec, this replaces the "MUTED" label above): no word says so, the pill keeps the name and the author and both lines go grey (45%) like the disc. The pill comes out less far (Foxy, 10 Dec): it slides 50 px, not 66, so its right edge stands on the 24 px side margin of the screen, in line with the end of the bar line and of the progress line (the 24 px line is Claude's pick, Foxy only said "not so far").
- **DONE 2c Loudest day (Foxy, 9 Dec): one day, inside 2a.** The old TODO text, kept for history: Now: the single calendar day of 2026 with the most trades (sample March 11, 23 trades), its market mood (Fear & Greed that day, sample Extreme Fear) and the hours of that day's trades. Under the chart one quiet sentence (Foxy, 8 Dec): "The whole market was in extreme fear that day." (the mood word follows the data). Foxy's alternative: the weekday and hour the wallet trades most across all of 2026 ("Thursdays, 2 PM"), maybe as a 7 x 24 grid with the strongest slot gold. Not decided. If the habit version is picked, convert the block times (UTC) to the phone's time zone first.
- **TODO credits screen (Foxy, 8 Dec).** Short end credits like a film, before the goal screen: "Made with Coingecko" and under it one line per screen with the Coingecko data behind it (for example "Your DNA: token categories", "You were early: holder history", "Market mood: Fear & Greed", "This year vs the past: wallet trades and Fear & Greed"). The same list goes into the README and the demo video. Not designed yet.
- **TODO .skr greeting.** The .skr name lookup needs a Solana RPC, which is not Coingecko. If the recap must be pure Coingecko, the intro greets with the short address only. Ask Foxy.
- **New cards that point at Purrfolio (proposals, canvas page 2).** A "On and off": the token the wallet sold out of and bought back the most, a 2026 strip of the times it was held, Mittens: "In Purrfolio, I'd show you why you left last time." B "One basket": one token's share of all trades as 100 dots, Mittens: "In Purrfolio, you pick your own limit. I just tell you when one token gets too big." Both from wallet trades only. Not in the flow yet.
- **TODO type test runs (Foxy, 9 Dec).** Before launch, run the type picker on about 500 real Solana wallets with the same Coingecko calls as the app (a script on the server, keys only in env vars, no wallet addresses in the repo or in logs). Mix them: small and big, new and old, memecoin traders, DeFi users, long holders, bots left out. For every run note which rules are met, all six scores and the winner. Look at: the share of each type (aim: no type over about 30%, every type at least about 5%, Loaf under about 20%), how often two scores are close (under 0.1 apart), and 20 random wallets by hand to see if the type feels right. Then tune the lines, the cap of 2.5 and the real hold rule, and run again until it looks right. Watch the API cost of 500 wallets (calls per wallet times 500) and the rate limit.
- **TODO legal pages for the dApp Store (Foxy, 9 Dec).** The dApp Store needs a terms of service page and a privacy policy page, each on its own public HTTPS address. Publisher: Foxy as a private person (Czech Republic); his full name is in the handoff, not in this public repo. Contact: purrfolioapp@gmail.com. Drafts done (Claude, 9 Dec): recap-privacy.md and recap-terms.md, same structure as purrfolioapp.com/privacy.html and terms.html. Still open: Foxy checks the three choices (Recaps deleted by 31 Mar 2027, an in-app "Delete my Recap data" button, the line that Recap is not endorsed by Coingecko or Solana Mobile), fills in the open source license name and the terms link, and decides who puts the pages on purrfolioapp.com (suggested /recap-privacy.html and /recap-terms.html). Sentences to add to both drafts for the seal (Foxy, 10 Dec; the two draft files are not in this repo, so they are not changed yet). Terms: "If you seal your goal onchain, the goal and your wallet address are written to the public Solana blockchain in a transaction your wallet signs. A sealed goal is public on Solana and cannot be changed or deleted, by you or by us." Privacy: "A sealed goal is public on Solana and cannot be deleted. We also keep the goal, your wallet address, the transaction signature and the time on our server, so next year's Purrfolio can find your promise." Not legal advice.
- **Legal pages, state of 10 Dec evening (Foxy).** The drafts of 9 Dec were never in this repo or on this Mac, so both texts were written anew from the app as it is: `docs/legal/recap-web-prompt.md` holds the terms, the privacy page and the task for the AI that edits purrfolioapp.com. Decided by Foxy: the pages go on the same domain (`/recap-terms.html`, `/recap-privacy.html`), plus a page `/recap` that shows the app and links to both; that address goes into the "App Website" field of the dApp Store. Recap has no account, so there is no delete button: deletion is by email. The line that Recap is not endorsed by Coingecko or Solana Mobile is in. The publisher's name is not in the file: the web AI takes it from the existing terms page. **How long a recap is kept (Foxy, 10 Dec: "2 days is far too short, until the end of this year"):** the newest finished recap of a wallet set stays until 31 Dec 2026, everything else goes after 2 days as before, and from 1 Jan 2027 every job goes after 2 days again. The rule is in `daily_cleanup` in `backend/supabase/schema.sql`; the privacy page names the same day, so change both together. A stored recap is still only reused for 12 hours (`JOB_TTL_MS`), so the longer keeping changes nothing a user sees. Still open: the links to both pages in the app, before sign in (after the pages are live); the repo has a license file only in `mobile/` (Apache 2.0, from the template), none at the root. Confirmed on 10 Dec: Supabase's data processing addendum is part of its terms of service for every organization (the organization's Legal Documents page says so, no signed copy is needed), and Foxy has no such agreement with Coingecko. Both are what the privacy page says. The new clean-up rule is live in Supabase since 10 Dec. Not legal advice.
- **Unslop test.** Foxy tried a polish pass with the unslop skill (Damir Sokolovsky, @heydamir, github.com/heydamir/unslop) on four screens and did not like it. He deleted the test page. He took one thing from it: the regular weight for the small quiet texts (section 0). Do not unslop the screens on your own.

## 14. Chart per screen (picked on page 2, built into the flow 8 Dec)

Every F02 screen and its V02 variants now use these charts. The page 2 row on the canvas shows each one alone.

- **0b Intro (G05_intro_1).** The line draws in 1.4 s and a gold dot rides on the curve while it draws, then stays at the end.
- **Fear & Greed gauges, one design everywhere (Foxy, 9 Dec: look C from page 2, board C55).** Half ring of blocks, outer radius 124 and inner 80, hairline dark gaps of 1 px between the blocks, FEAR and GREED in small muted caps under the two ends. No block jumps out. Needle: milk, 5 wide, it stays inside the ring (ends 8 px before the inner edge) so it never covers a number, round hub of 8. Motion: the gauge fades in with all blocks dim (24% opacity). At about 0.9 s the needle sweeps from FEAR to the result (about 1.6 s, ease in and out). Every block the needle passes lights up (0.3 s) and stays lit. The result block gets a soft glow behind it (blur of 9 in its own colour, up to 90% then settles at 50%) and its number pops in (scale from 60%). 1b: one value on a fixed scale of five equal blocks, the blocks after the value stay dim like an unfilled speedometer, colours #6E6A7A, #C3CAD6, #8F8899, #FFC857, #FFE3A3, only the index number inside the result block. 2b: blocks sized by share of days, coloured by size (gold for the biggest, then #EFCF8C, #C8BBA0, #8F8899, #5E5A68), the needle stops in the middle of the biggest block, the blocks after it light up one by one after the needle lands, every block that has room shows its % (14 px, the result 20 px). Screen 10 is parked, its small gauges still use the old look. Reduced motion: the end state.
- **1 First trade (G03_first_2).** Big gold "$JUP". The year strip at the bottom ("DAY 3 OF 365", "362 days to go") is gone (Foxy, 9 Dec: 2a shows the year right after it). Under $JUP: "on a Saturday" (the weekday follows the data). Then the Fear & Greed of that day as a BIG gauge in the free space above the footer (Foxy, 9 Dec): label "Fear & Greed that day" on top, the gauge (see the gauge rule above) with five equal slices in the mood colours, the index number (sample 64) inside the result slice, and under the gauge only the mood word in gold (sample Greed). Data: Coingecko Fear & Greed history for that date.
- **2a Days and the busiest day (Foxy, 9 Dec, 2a and 2c in one).** Gold serif "this year you traded on" (not "showed up", that word stays only in the warm line), the big number of active days, "days", the warm line. No gold bubble (Foxy, 9 Dec): ALL trades of 2026 sit as a small line right UNDER the heatmap, the number gold and bold (18 px) and next to it the word "trades" in regular weight (14 px, #C9C1D2, lower case) (sample 612, the same number as on the card 8c). Then the heatmap: one square per day, no labels under it (no month names, no "one square per day"). Brightness follows the trades of that day in 6 gold steps, measured against the user's OWN busiest day: under 10%, 10 to 20%, 20 to 35%, 35 to 50%, 50 to 75%, 75 to 99% (gold at 16, 30, 46, 64, 84, 100% opacity, the top step with a soft glow). The busiest day itself is white hot (#FFF3D1) with a glow and a thin gold ring around it. Days with no trade are rgba(255,248,231,.09). Under the heatmap the hours of the busiest day as bars (the busiest hour gold, labels 12a 6a 12p 6p 11p) and ONE line on one row, 14 px: "You were busiest at **2 PM** on **March 11** with **5 trades**." (gold: the hour with AM/PM, the month and day, the number with "trades"; the number is the trades in that hour). If a long date or a big number would wrap, shrink the font so it stays on one row. Under it the quiet line "The whole market was in extreme fear that day." (mood word from the Coingecko Fear & Greed of that day). Gone: the loudest month disc, the "BUSIEST DAY" heading, "We hope there was coffee." **Added 10 Dec (Foxy):** the hours, the line under them and the mood line all belong to the one busiest day (not to an average of the year), so a gold disc beside the number names it: small capitals "BUSIEST DAY" and the date as "Aug 27" (118 px, the same disc and place as "SINCE Jan" on screen 4). It shows only together with the hours chart (a busiest day of 3 trades or more). The warm line: under 75 days "You touched a lot of grass.", 75 to 200 "You showed up. A lot.", over 200 "Do you ever touch grass?" (Foxy moved the lower limit from 50 to 75 on 10 Dec: 53 days is not "a lot").
- **2b Mood (G04_mood_1).** Gold serif "you traded most on <mood> days". No "market mood" bubble (Foxy, 9 Dec): the mood word is already in the gold line. The gauge and its motion follow the gauge rule above (look C). The FEAR and GREED end labels are muted #C9C1D2. The blocks stay in their order from fear (left) to greed (right).
- **3a Quick guess.** In the big question "trade the most?" is gold (Foxy, 9 Dec).
- **3b Top tokens (G07_top_1).** Under "What loyalty!" a heatmap of the top token only (Foxy, 9 Dec): small gold label "$JUP DAYS", one square per day of 2026, same 6 gold steps as 2a but measured against the busiest day of that token, its busiest day white hot (no ring). Then the small label "OTHERS" and the list below. The list starts at place 2 (place 1 is the big number above). Letter avatar, name, trades, and a 2 px bar under each. The full bar length equals the number one token, no caption under the list (Foxy, 9 Dec). **Added 10 Dec (Foxy):** a tap on a token of the list (places 2 to 5) turns its row gold (place, ticker, bar, count) and shows that token in the heatmap: the label becomes its "$TICKER DAYS" and the squares its days, measured against its own busiest day. A tap on the same row takes it back to the winner, a tap on another row switches. The swap fades in 0.26 s. No extra Coingecko call: the story now carries the days of every listed token (`top.tokens[].days`, story version 14), counted from the trades the recap has anyway. A story from before has no such days and its rows are not buttons.
- **4 DNA (G07_dna_1).** Stacked bars per month by trades, top three groups in gold, silver, violet, the rest dark. Legend under it, no footer note (the note "Counted by trades, not by money" was removed on 10 Dec). A tap on a block opens a bubble with its three most traded tokens of that month.
- **5 Early (G03_early_3).** Big gold "$BONK", the warm line right under it (wraps left of the disc). The chart has no axis numbers. Under the chart, centred, the WHITE serif line "from 3,100 holders to 41,000" (24 px, no side lines; Foxy, 9 Dec).
- **6 Still standing (G09_stand_1, "drain").** 48 dots start all gold. Then ALL dead tokens blink twice together and go out together (Foxy, 9 Dec), while the counter on the right runs up to the final number. Labels "STILL TRADING" left and "GONE" right, no line under the dots (Foxy, 9 Dec: the number and the disc already say it), only the gone counter on the right. Timing: the dots fill in until about 1.4 s, then all 48 stay full and gold for 0.6 s (Foxy, 9 Dec). At about 2.0 s all dead dots start at once, 1.0 s in all: two quick blinks (down to 10% and back, twice, about 0.14 s each step), then they fade out and shrink to 40%. The counter runs from 0 to the number of gone tokens while they fade (about 2.7 s to 3.15 s). The counter lives in the component state, not in an inline script.
- **7 Held (G03_held_1): the month chart (Foxy, 10 Dec; it replaces the squares, one per day, of the same day).** "days holding $JUP" and everything above the chart stay: the number, the disc "since <month>" only for a long hold that is still held, the white line, the warm line, and the short hold variant without the disc. The hold is one unbroken streak from the first buy to the sale of everything, or to today; selling a part or buying more does not break it. Only the first and the last day the story already carries are used (`hold.from`, `hold.to`, `hold.held`), no extra Coingecko call.
  - The 12 months of 2026 as rounded blocks in one row across the content width: gap 4, height 40, radius 4, the empty track Warm Milk at 7%. Under them the month letters J F M A M J J A S O N D (12 px, weight 400): the month of today milk and weight 800, the months of the hold #C9C1D2, the rest #9A93A6.
  - The gold (from #FFD87A at the top to #FFC857) is cut to the blocks and covers exactly the days held: the month of the buy only from the day of the buy, the last month only up to the last day. A soft gold shadow lies behind it.
  - Motion: the gold sweeps once from the day of the buy to the end (1.6 s after 0.55 s, ease in and out). A gold tick (1.5 px, from 7 px above the blocks to their bottom) marks the buy. The end mark (2.5 px) pops in at 2.1 s: still held is milk with a soft glow that then pulses (opacity 1 to 0.25, 1.1 s, back and forth); sold is gold and does not pulse. Reduced motion shows the end state.
  - Labels, two lines each: small capitals (10 px, 800, letter spacing 1 px, #C9C1D2) and the value under them (15 px, 800). At the tick "BOUGHT" and the date in gold ("May 10"). At the end mark "STILL HELD" and "today" in milk, or "SOLD" and the date in milk. Both stand above the blocks, BOUGHT left aligned at its tick, the end label right aligned at its mark.
  - A short hold, where the two would overlap: BOUGHT stays above, the end label goes under the month letters and the end mark points down to it (from the top of the blocks to 7 px under them). Each label is then left aligned at its mark, or right aligned at it when it would stick out past the right edge.
  - "Bought before 2026" (the gold from the left edge of January, no tick, "BOUGHT / before 2026") is in Foxy's spec but **cannot happen with the data the recap has**: the hold is found in the trades of 2026 only, so a buy before the year is never seen and every hold starts at a buy of this year. Not built. It would need the older trades, which means more Coingecko calls.
  - The progress bar of this part fills in 2.4 s now (1.7 s before), up to the pop of the end mark.
- **9b Result.** Original kept.
- **11 Age (Foxy, 9 Dec: AGE 5A from page 2).** The bar chart and the Oldest / Newest rows are gone. Under the warm line two trading cards side by side, tilted a little (-4 and +4 degrees), like the gacha pack: left the OLDEST token traded on a silver card (#C3CAD6, ink text), right the YOUNGEST on a gold card with a soft glow and a slow holo shine that sweeps over it every few seconds. Each card has a thin inner frame, the label and the launch year on top, a coin with the first letter of the token and two thin rings in the middle, the token name, and a row "Age" (years since launch, "brand new" for a 2026 launch). Under the big year the white serif line "on average" (Foxy, 9 Dec, so 2023 is not read as a range against the cards). Token names on the cards with $ ($SOL, $ORBT). Under the cards the gold serif line "six years apart" (years between the two launch years, written as a word). Launch year from the Coingecko launch date of the token (genesis date); tokens without one are left out. If only one token has a launch date the screen is skipped anyway (under 3, section 12).

## 15. Your type: one type per wallet, shown as the title of your card (Claude's proposal, 8 Dec, not confirmed by Foxy)

How the type is picked (Foxy, 9 Dec: the strongest fit, not the first one in the list). Each of the rules 1 to 6 gets a score = the wallet's value divided by the rule's line, capped at 2.5 so that no rule wins just because its numbers can get huge. Only a score of 1 or more counts (the rule is met). The highest score wins; a tie goes to the lower number in the table. No rule met: Loaf.

| # | Score |
|---|---|
| 1 Diamond Paw | longest REAL hold in days / 180 |
| 2 Scout | holder growth since the first buy / 10 |
| 3 Survivor Picker | share of picks that still trade / 0.5 (only with 8 or more picks) |
| 4 Narrative Hopper | number of eras / 3 |
| 5 Night Shift Cat | share of trades between 22:00 and 04:00 phone time / 0.5 |
| 6 Zoomies | share of holds under 2 days / 0.5 |

A REAL hold for Diamond Paw (Foxy: lots of people sit on SOL and dead coins for years, so a plain long hold would make almost everyone a Diamond Paw): leave out SOL, stablecoins, liquid staking tokens and wrapped BTC/ETH (like the DNA, K5), the token must still trade, and the wallet must have done something with it during the hold (bought more or sold part), so a forgotten bag does not count. Claude's proposal, check it in the test runs.

Every wallet gets exactly one type: Loaf catches everyone else (the old Loaf rule "under the full Wrapped threshold" is gone, because such wallets now see "Not much data"). Since 9 Dec (Foxy) there is no separate type screen: 8b and 8c are the same card, with 8c as the template. The pack (8a) opens straight onto the card, and the card's big title is the type (first word white, last line gold, a one word type is one gold line: SCOUT, ZOOMIES, LOAF; NIGHT / SHIFT CAT, NARRATIVE / HOPPER, SURVIVOR / PICKER, DIAMOND / PAW). All seven cards are drawn in the flow (F02_TypeA and the V02_Type_* boards, still with the pink AI TIP stickies for the rules). Under the card one short white line in Instrument Serif italic, centred, 23 px, starting with a small letter and with no full stop (Foxy, 9 Dec), it says why this type: "you held $JUP for 214 days and never let go", "you found $BONK at 3,100 holders, now it has 41,000", "26 of your 40 picks still trade", "memes in spring, AI in summer, DePIN in autumn", "most of your trades happened after 10 PM", "half of your holds lasted less than 2 days", "a calm year, loaves know how to wait" (token names and numbers from the data; balance the two lines when it wraps). The dots and "Why you got it" in the table below are no longer shown; they stay here only because they explain each rule.

| # | Type | When | Sentence (sample) | Dots | Why you got it |
|---|---|---|---|---|---|
| 1 | Diamond Paw | a token that still trades was held 180 days or more | "You held JUP for 214 days." (until 14 Dec with "and never let go", section 29) | 12, one per month, held months gold | 214 days holding JUP; 31/48 picks still trade |
| 2 | Scout | a token's holders grew 10 times or more after the first buy, from under 5,000 holders at the buy (screen 5 data, situation "early" of section 29) | "You joined BONK at about 3,100 holders. It has about 41,000 now." | 13, one per 3,100 holders, the first gold | 13× more holders since you joined; 41,000 holders today |
| 3 | Survivor Picker | half or more of 8 or more picks still trade (screen 6 data) | "26 of your 40 picks still trade." | one per token, the living ones gold | 26/40 picks still trade; 40 tokens traded |
| 4 | Narrative Hopper | the year had 3 or more eras (DNA data) | "Memes in spring, AI in summer, DePIN in autumn." | 12 months in the three DNA colours | 3 eras in one year; the month the second era began |
| 5 | Night Shift Cat | half or more of the trades between 22:00 and 04:00 phone time | "Most of your trades happened late at night." | 24, one per hour, night hours gold (no hour number on the screen) | 6/10 trades late at night; nights traded |
| 6 | Zoomies | half or more of the holds lasted under 2 days | "Half of your holds lasted less than 2 days." | 10, one per tenth of the holds | 6/10 holds under 2 days; trades this year |
| 7 | Loaf | none of the above | "A calm year. Loaves know how to wait." under 75 active days; from 75 "no single habit ruled your year", over 200 "always around, never one habit" (section 29) | 12 months, months with a trade gold | trades this year; months with a trade |

Night Shift Cat needs the block times converted from UTC to the phone's time zone. Token names follow the share card rule (name only for tokens with 1,000 or more holders).

## 16. Loading, waiting and notifications (Foxy's ask, logic by Claude, 9 Dec)

The recap is computed on the server as a job in a queue. The phone only shows the state of that job.

**Normal (0a, F02_Load).** The six lines change every 2 s and loop through all six (the canvas board was stuck on the first four, fixed). Under the dots, quiet and centred (13 px, regular, #9A93A6): "Big wallets take a little longer. Thanks for waiting."

**Error.** If a request fails, the hint line changes to "Something went wrong on our side. Trying again…" and the app retries by itself after 2 s, 5 s and 15 s. Nothing else on the screen changes. Never show fake or demo data.

**The place in line (Foxy, 10 Dec).** The first 5 s of the screen are as above. A recap that is not ready after 5 s gets a pill under the progress dots (fade in and 8 px up, 0.5 s; reduced motion: it is just there). Nothing above it moves when it comes.
- The glass of the next arrow: fill rgba(12,10,18,0.42) over a blur of 14 (expo-blur, tint dark), a 1 px Warm Milk ring at 40% on the inner edge, fully rounded, padding 10 and 18.
- Left: "IN LINE" (9 px, 800, letter spacing 0.9, #C9C1D2) and under it the place in gold ("#7", 22 px, 800, tabular numbers). A 1 px divider, milk at 18%. Right: "WAITING" and the time in milk ("0:14"), counted from the moment the loading screen came, which is right after the tap that asked for the recap.
- Nothing ahead (0): the left side says "YOUR TURN" and "Sniffing" in gold.
- The hint under the pill, on one line: "Lots of people are opening their Recap right now." while others are ahead, "Almost there. Thanks for waiting." when it is the user's turn.
- The place cannot be loaded: no left side and no divider, only the time, and the hint stays "Big wallets take a little longer. Thanks for waiting." (it says nothing about other people when nothing is known). Never a made up number.
- The pill stays on the slow state below and keeps counting (it does not slide in a second time). When the answer comes it fades away. A recap whose answer came before 5 s never gets a pill.
- Where the place comes from: every answer about a job that is not finished (`POST /recap`, `GET /recap/:id`, asked every 2 s as before, no extra request) carries `ahead`: the number of other jobs that are queued or running, were created earlier, and were touched by a worker in the last 60 s (a job of an app that was closed drops out). Only this number leaves the server, nothing of another job. The server has no strict line: recaps are computed side by side and share one Coingecko limit, so the older ones are served first in effect; with nothing older still running the place is 0. The number shown is `ahead` as it is: "#1" means one recap is ahead.
- In development the states can be looked at alone: `/loading?preview=normal&ahead=7`, `ahead=0`, without `ahead` (place not known), and `preview=slow` the same way. Never in a release build.

**Slow (V02_LoadSlow).** After 15 s (Foxy, 10 Dec; 30 s before), or after the 3 retries failed: the gold line changes to "This is taking longer than we expected." and under it "Lots of people are opening their Recap right now. You are in the queue, so you can close the app. We will send you a notification when your Recap is ready." The job keeps running on the server. If notifications are off, a quiet outline button "Turn on notifications" asks for the Android permission (POST_NOTIFICATIONS, Android 13 and newer). If they are on, no button. If the Recap finishes while the app is still open, the screen simply goes to the intro.

**Notifications** (sender: the cat's name, cat voice, never about prices or advice):
1. The moment the Recap is ready: "Your 2026 Recap is ready. Mittens sniffed through every trade."
2. If it was not opened after 24 h: "Your Recap is still waiting. Mittens saved you a seat."
3. If it is still not opened 3 days after it was ready: "Your 2026 Solana Recap is ready whenever you are."
4. From then on the same push 3 once a day until the Recap is opened (Foxy, 9 Dec).

Rules: never two on the same day, none between 21:00 and 09:00 phone time (a push that falls in that window waits until 09:00), stop for good as soon as the Recap is opened or notifications are turned off. A tap opens the app straight on the intro of the finished Recap. Check that push works on the Seeker (Firebase Cloud Messaging needs Google Play services) before relying on it.

## 17. Android permissions (checked 10 Dec, Foxy's ask before the dApp Store)

The release build asks for four permissions. All four are given at install, none shows a prompt to the user.

| Permission | Why it is there |
| --- | --- |
| `INTERNET` | The backend (recap, sign in, seal) and token logos. |
| `ACCESS_NETWORK_STATE` | Comes with `expo-image` and the audio player: they look whether the phone is online. |
| `MODIFY_AUDIO_SETTINGS` | Comes with `expo-audio`: the recap song. |
| `DETECT_SCREEN_CAPTURE` | A screenshot on a story screen opens the share sheet (section 1). Android 14 and newer. |

`app.purrfolio.recap.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` is also in the list. It is the app's own, made by the Android library every app has, and it guards the app's inner messages from other apps.

Taken out on 10 Dec, in `app.json` ("blockedPermissions", so a library can not bring them back):

- `POST_NOTIFICATIONS`: push is cut (section 16), the app never asked and nothing could be sent. When push comes back: out of "blockedPermissions", into "permissions".
- `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK` and the media service: `expo-audio` adds them for music that plays on with the app closed. The song stops when the app leaves the screen, so the plugin now runs with `enableBackgroundPlayback: false` (and `recordAudioAndroid: false`, the app never records).
- `VIBRATE`: from `expo-haptics`, which no code used. The library is removed.
- `WAKE_LOCK`: from the audio player library, used only for playing with the screen off.
- `ACTIVITY_RECOGNITION`: came with `expo-sensors`, removed earlier, still inside the APK built before that.

Blocked since before: `SYSTEM_ALERT_WINDOW`, `RECORD_AUDIO`, the storage and media reading ones and `ACCESS_MEDIA_LOCATION`. Saving a share image needs none of them on Android 10 and newer.

The development build asks for three more (`SYSTEM_ALERT_WINDOW`, `CHANGE_WIFI_MULTICAST_STATE`, `ACCESS_LOCAL_NETWORK`): they belong to the Expo development tools and are not in a release.

How to check: build, then read `android/app/build/intermediates/merged_manifests/release/processReleaseManifest/AndroidManifest.xml`, or run `aapt dump permissions` on the APK. Some entries are written over several lines, so a one line search misses them.

Tested on the Seeker with the development build made from this config: the song plays, stops when the app goes to the background and plays again when it is back, no crash, no service running.

## 18. Terms line, own goal warning, end of the seal note, license (Foxy, 10 Dec, night)

**Terms line on the opener.** Under the two buttons, centred, 12 px, `#9A93A6`: "By signing in you agree to the Terms and Privacy." "Terms" and "Privacy" are underlined links that open `https://recap.purrfolioapp.com/terms.html` and `/privacy.html` in the browser (both in `AppConfig.legal`; builds 1 to 3 open the old addresses on purrfolioapp.com, which redirect there since 14 Dec). The "and" is Foxy's wording (10 Dec, night); the first version kept the privacy page out of the agreeing. Section 3 of the terms used to say the privacy page only informs and nobody has to agree to it; that sentence was taken out the same night, on the website and in `docs/legal/recap-web-prompt.md`, so the line and the terms no longer say different things. A signed in user sees the two links alone: "Terms and Privacy." The line sits in the bottom padding of the screen (the block of buttons is pulled down by exactly its height), so the buttons and everything above them stay where they were on every screen size. Claude's pick, to keep "nothing may move": the line is under both buttons, not between them. Preview in development builds: `purrfolio-recap:///?preview=signedout` shows the signed out line without signing out.

**Warning for an own goal.** With "Other" picked, under the field, 12 px, `#C9C1D2`: "Don't write anything personal. It stays public on Solana forever." Shown only where sealing is on: a goal that is just set never leaves the phone, so the line would not be true there. Seen on the Seeker with the keyboard up and down: the seal button, its line and "Just set my goal" stay on the screen.

**End of the seal note.** `daily_cleanup` in `backend/supabase/schema.sql` keeps a row of `promises` to the end of the year after its recap year and removes it from 1 January two years after it (a goal of the 2026 recap: from 1 January 2028, at the first daily run, 05:00 UTC). Foxy's pick, 10 Dec, night: the end of 2027, as the live privacy page says; his list had said 1 April 2028 first. The wallet's row in `seal_tries` goes in the same run, unless the wallet has a newer promise that still stands. Claude's addition, so the privacy page is true for everybody: a counter of a wallet that tried and never sealed goes by the same day, counted from its last try (a try before April belongs to the recap of the year before). Until then nothing about sealing changes. What is on Solana stays for good. The privacy page (section 8) names 31 December 2027: change both together.

Tested outside the repo in a local Postgres (PGlite): the whole schema file run twice, then the function with the real clock (old rows go, rows of 2026 stay, a second run changes nothing), and the stored function with its clock set to 31 Dec 2027 23:59:59 UTC (everything stays), 1 Jan 2028 00:00 and 05:00 UTC (the 2026 notes and their counters go, a wallet with a 2027 promise keeps its counter), 31 Dec 2028 and 1 Jan 2029 (the 2027 rows). 16 checks pass; the earlier test of the recap rule still passes. **Live in Supabase since 10 Dec, about 18:20 UTC** (Foxy: "you can do that yourself"; Claude ran the function only in the SQL editor, the same text as tested, compared by its SHA-256 before the run). Checked there: one function of that name, the new rule is in it, the backend's role can run it and the public roles cannot, and the rows are untouched (1 promise, 1 counter, 17 jobs).

**License.** `LICENSE` at the root is the Apache License 2.0, the same file as `mobile/LICENSE` (the template's). It carries no copyright line: Foxy gives the line, no personal name goes into this public repo. The README names what the license does not cover: the two audio files, and Mittens, the Purrfolio name and the art (as the Recap terms say, section 11).

**How long the providers keep logs and backups (their docs and our dashboards, 10 Dec).** Vercel, Hobby plan: runtime logs 1 hour, the free observability data 12 hours, a deployment with its build log 30 days (no user data in it). Supabase, Free plan: API and database logs 1 day, no backups at all ("Free Plan does not include project backups"), so a deleted row is gone at once. A free project is paused after a week without use. The privacy page says "at most a few days", which holds.

**The website.** The three pages are live on purrfolioapp.com since 10 Dec (the website's own repo, made from `docs/legal/recap-web-prompt.md`). A second set of drafts with another design sits outside this repo; Claude filled them with the same texts word for word and changed nothing on the website. See the progress log for what is open.

**The legal file follows the live pages again (Claude, 14 Dec).** The pages moved to `recap.purrfolioapp.com` (`/terms.html`, `/privacy.html`, `/`) and got new text on 13 and 14 Dec (limits, Seeker Genesis Token, Helius, Telegram alerts, the kept trades, no backup), while `docs/legal/recap-web-prompt.md` still held the text of 10 Dec. The file is now made from the live pages, word for word, with `[NAME]` in place of the name, and its head says where the pages are and how a change goes. Every statement of both pages was checked against the code on 14 Dec. Two sentences of the privacy page did not fit and are changed in the file, ahead of the live page (the file lists them under "Waiting for the website"): section 4 now names that the phone keeps whether the signed in wallet was left out as a bot (`mainSkipped`), and section 10 says what happens when a wallet cannot add the address we send for the ownership check (one added wallet without a Seeker Genesis Token, ten with one). Not checked: the settings on Vercel (`KEEP_BOT_VERDICTS`, the node address), and whether an error text of Coingecko that the server copies into its log (`recap failed: ...`) can carry a wallet address, which the privacy page rules out.

## 19. First dApp Store build: no music (Foxy, 10 Dec, night)

Foxy: the first dApp Store release ships without any music, the music comes with the next update (he is still waiting for an approval).

- `mobile/features/music/tracks.ts`: both tracks have `file: null`. The player is never made, the record never shows, and Metro no longer packs the two audio files. The comment there says how to bring the music back.
- `mobile/app.json`: `MODIFY_AUDIO_SETTINGS` is in `blockedPermissions` (nothing plays, so nothing needs it; take it out again with the music), and `android.versionCode` is written down as 1.
- The release APK built this way (arm64 only, about 50 MB): package `app.purrfolio.recap`, version 1.0.0 (1), no audio file inside, permissions `INTERNET`, `ACCESS_NETWORK_STATE`, `DETECT_SCREEN_CAPTURE` and the app's own receiver permission.
- **Our own signing key (Foxy's yes, 10 Dec, night).** It lives outside the repo in `~/purrfolio-keys`: `recap-release.keystore` (alias `recap`, `CN=Purrfolio Recap, O=Purrfolio`) and `recap-release.password.txt` with a random password that was never printed. Certificate SHA-256: `43c3934f4eb8c67bcf748e68a9097e946970cb75622643b7e19ea8a8ac3eb2aa`. The key is for good: every later version must be signed with it, so Foxy keeps a copy of both files somewhere safe. Never copy them into the repo.
- Gradle still signs the release with the debug key (prebuild rewrites `build.gradle`); `mobile/scripts/sign-release.sh` then signs the APK again with our key and writes `purrfolio-recap.apk` next to it. Check before every upload that the script prints the fingerprint above. A phone that has a debug signed build must uninstall it before this one installs.
- Security check of the signed APK (10 Dec, night, Foxy's ask): one signer, our key, v2 and v3, nothing left of the debug signature; not debuggable, no cleartext traffic, no dev menu; no key, name or audio file in the bundle (the only "private key" strings are error texts of the crypto libraries). One fix from it: `android.allowBackup` is `false` in `mobile/app.json`, so the sign in token in AsyncStorage does not go into Android's backup. Left as is: `requestLegacyExternalStorage` in the manifest (does nothing without a storage permission) and the code is not minified.
- The store already holds version code 1 (the first signed APK, uploaded by Foxy before the backup fix), so the build with the fix is version code 2, still 1.0.0. Every upload needs a higher `android.versionCode` in `mobile/app.json`.
- Not tested on the Seeker: the phone was unplugged.
- `LICENSE`: the line in the appendix reads "Copyright 2026 Purrfolio" (Foxy's yes, no personal name).
- The two audio files are still in `mobile/assets/music` in the public repo. Open for Foxy: whether they stay there while the approval is pending.

## 20. Hard stops for Coingecko credits (Foxy's yes, 10 Dec, night)

Why: sign in is free for any throwaway keypair, and a signed in wallet could add ten busy public wallets. One such recap can cost thousands of calls, and the plan gives 500 000 a month. Measured on 10 Dec: the 17 real recaps took 23 calls on average, 84 at most.

The numbers live in `backend/src/recap-jobs.ts`. A recap that is stored already is always shown; the stops only stand before work that costs calls.

| Stop | Number | What happens |
|---|---|---|
| One recap | 1 000 calls (Foxy, 13 Dec; before 10 000) | No call past it. If the wallets and their tokens cannot be read within it, the recap fails: it is never told from a part of the year. The DNA and "You were early" are extras and are left out instead. |
| The day, all recaps | 40 000 calls | New recaps are refused until the next UTC day. |
| The month, all recaps | no stop (Foxy's call; Claude proposed 425 000) | The daily check still only warns in the log at 70 % of the plan. With the day stop the month can reach about 1.2 million calls, more than the plan gives: what Coingecko does past the plan (refuse or bill) is for Foxy to check. |
| One signed in wallet, Coingecko calls per UTC day | 1 000 calls (Foxy, 13 Dec) | Over all its recaps, remakes of a partial story included. Past it a new recap is refused (`daily`), a partial story is given as it is, and a running recap stops at what is left (it fails rather than go past it). Stored recaps show. Table `owner_calls` (wallet, day, count), kept three days. The calls are reserved before they are made, in parts of 100 (atomically in the database, never past 1 000 for the day), and what a worker did not use is given back when it stops: five recaps of one wallet started at once stay within the 1 000 together (before 13 Dec evening they were added only at the end). A database that fails never stops a recap: the recap's own ceiling then holds and its calls are added when it stops. |
| One signed in wallet, per UTC day | 5 new recaps | A recap that failed after fewer than 200 calls (Coingecko was down) takes no place. Claude's number: Foxy saw "3" in the proposal and then gave his own rule below; 5 leaves room for adding wallets one by one. |
| One signed in wallet, for good | 10 different added wallets with a Seeker Genesis Token, 1 without (Foxy, 13 Dec; before 10 for all) | Foxy's rule. The signed in wallet itself is not counted. Removing a wallet in the app does not give the place back. The token is checked at sign in on the Solana node (Helius in `SOLANA_MAINNET_RPC_URL`; the public node only when that is empty), 3 s for the whole check (both questions together), and its answer goes into the signed session token, never into the database. A token from before, or a node that failed at sign in: checked again at each recap, nothing kept; a node that fails then counts as no token that time. Wallets added before stay usable; only a new one past the number is refused (`wallets`). |

- The time zone is brought to one spelling before the job key is made, so another spelling of the same zone is the same recap.
- The server answers a refused recap with 429 and a reason (`busy`, `daily`, `wallets`). Its log line carries the reason only.
- The database decides (`recap_admit` in `backend/supabase/schema.sql`), under a lock per owner. New table `owner_marks`: the signed in wallet and one mark per added wallet. A mark is a keyed hash made by the server (the key is the session secret), so the table shows how many different wallets an owner added, never which. If the session secret is changed, the old marks no longer match and an owner could add up to ten more.
- `daily_cleanup` removes the marks with the recaps: kept to the end of 2026, after that for 2 days. So "for good" means for this Recap year.
- Fixed on the way: the calls of a recap that ran out of time and was carried on by a later request were not added to the day's count. They are now, when each worker stops.
- The day budget is read from the usage counts, which grow when a worker stops. Recaps that are running at that moment are not in them yet, so the real stop can be late by the calls of those recaps.
- App: the loading screen has a note for each reason and a "Back" button, and asks nothing again after a refusal (`mobile/app/loading.tsx`, previews `/loading?preview=busy`, `daily`, `wallets`). Wording by Claude, not confirmed by Foxy. The build in the dApp Store (version code 2) does not have it: there a refused recap looks like the usual "Trying again" and then the slow state.
- Tested: 115 server tests, and `recap_admit` with `daily_cleanup` in a local Postgres outside the repo (32 checks, the schema file run twice). Not looked at on the Seeker: the phone was unplugged.
- **Live since 10 Dec, about 20:50 UTC (Foxy's yes).** First the new part of `schema.sql` was run in the Supabase SQL editor (the table, `recap_admit`, its rights, the new `daily_cleanup`; the same text as tested, compared by its SHA-256, and tried before on a copy of the old schema), then the server was deployed by the push. Checked in Supabase: one `recap_admit`, one `daily_cleanup` with the marks and the seal rule in it, only the backend's role may run and read, row level security is on, no row was touched (1 promise, 1 counter, 17 jobs, 0 marks). Checked at Vercel: the deploy of that commit is ready, `/health` answers, `/recap` without a session answers 401. Not checked: a new recap of a signed in wallet through the live server (the phone was unplugged). The order matters for any later change too: the database first, then the server.
- The privacy page does not name the marks yet (sections 3 and 8). It changes before or with the deploy.

## 21. dApp Store review of 11 Dec: the name in the wallet's sheet

The store sent the submission back. Two points: "Recap" looks identical or very similar to the publisher's existing app "Purrfolio" and they ask to make one app of the two; and when the app connects, the wallet shows the name "Purrfolioapp" and not "Recap".

- What the app sent: name "Purrfolio Recap", uri `https://purrfolioapp.com`. The reviewer saw neither "Purrfolio Recap" nor "Recap", so the wallet's sheet is led by the host of the uri (the Seeker Connect guide says the same: the wallet shows the uri's host).
- Done: the name is "Recap" now (`mobile/constants/app-config.ts`), the app's name in the store.
- Not done, open for Foxy: the host. A host that reads as Recap would be `recap.purrfolioapp.com`. It answers already (the domain's DNS is at Vercel) but with 404: it is not tied to the website yet. It needs the website to serve it, `SIGN_IN_DOMAIN` on the server (the sign in message names the host and must match), one sentence in section 5 of the terms, and a look on the Seeker at what the wallet makes of a subdomain before anything is sent to the store again. Not tested: the phone was unplugged.
- The first point is not a code matter: Foxy answers the store (one app or two).

## 22. Where the Coingecko calls go (analysis, 11 Dec, nothing changed)

Measured: 17 real recaps, 23 calls on average, 84 at most. At that price the plan's 500 000 calls are about 21 000 recaps a month.

- A wallet's year is read in 30 day windows (the API allows no longer one), so a wallet costs 12 calls in December even when it never traded. That is half of an ordinary recap.
- Token facts go 50 tokens per call and are shared by everyone for 12 hours. Token info (tags, holders) is one call per token, kept 24 hours; coin categories one call per coin, kept 7 days; a holders chart only for tokens that could be "You were early". For a wallet with many tokens this part is the largest.
- The lists of SOL like coins and stablecoins and the two market lines are a few calls a day for everyone together.
- The same wallet set reuses its recap for 12 hours. After that, and whenever a wallet is added or removed, every wallet of the set is read again from nothing.

Ways to spend less, best first:
1. Reuse a finished recap for 24 hours, not 12. No new stored data. A trade shows up to a day late.
2. Keep token info for 3 days, not 1. The holders number shown as today's can then be 3 days old.
3. Remember which closed 30 day windows of a wallet were empty and skip them. Saves up to 11 of 12 calls for a quiet wallet. Stores a new fact per wallet, so the privacy page needs a line.
4. Keep the shortened trades of a wallet for a day, so adding a wallet does not read the others again. The privacy page says they are removed when the recap is done: that sentence would change.

## 23. Read once, kept to the end of the year (Foxy, 11 Dec)

Foxy's call after section 22, stronger than the 24 hours and 3 days proposed there: what was read once is not read again in 2026.

- **A finished recap** of the same wallet set and time zone is given again until 31 Dec 2026 (it was 12 hours). No call. `recap-jobs.ts` asks the job store for any job of the set, not only one of the last 12 hours. The database kept the newest finished recap of a set that long already, so nothing changes there.
- **The trades of a wallet** are kept in the shortened form the server made of them (the decisions: time, tokens, amounts, dollars) until 31 Dec 2026, in the shared cache under `wallet:2026:<address>`. A wallet is read from Coingecko once, whoever adds it and in whatever set. A wallet that trades like a bot is not kept. A cache that cannot be read or written only costs the calls again.
- **Empty months** need no rule of their own: a wallet that is kept is not read again at all, so a quiet wallet costs its 12 calls once.
- **Token info** (tags, holders), coin categories and holders charts are kept until 31 Dec 2026 (they were 24 hours, 7 days, 24 hours).
- Not changed: token facts (price, money in the pools, 24 h volume, 50 tokens per call) stay at 12 hours, because "Still trading" and "Gone" are read from them. The lists of SOL like coins and stablecoins and the two market lines stay as they were: a few calls a day for everyone.
- After the year everything goes back to the old times.
- No change in the database: the cache table takes the time to keep with every write, and `daily_cleanup` removes what is past it, so the kept wallets go on 1 January.

What this means for the story, said to Foxy:
- A recap shows a wallet as it was on the day it was first read. A trade made after that day is not in any recap of 2026, and a wallet that had too little data stays so. Raising `STORY_VERSION` makes the stories again but from the kept trades.
- The holders of a token "today" are the holders of the day the token was first read.

Before this goes live the privacy page changes (its section 12 says the page changes first): the server now keeps the shortened trades. The sentences were given to Foxy for the website. The copy in `docs/legal/recap-web-prompt.md` is behind the live pages (the limits paragraph, the backup sentence) and was not touched.

To watch: the database is on the free plan (500 MB). A kept wallet is small for an ordinary wallet and a few MB for one near the bot rules.

Checked: backend tests 119 pass (4 new: the recap to the end of the year, a wallet read once, a bot not kept and a failing cache, token info to the end of the year), `tsc` clean. Not checked: the live server.

## 24. Second dApp Store build (11 Dec): version code 3

Same as section 19, with the wallet name "Recap" (section 21) and the notes for a refused recap (section 20). Still no music. Signed with the same key.


## 25. Bot verdict kept to the end of the year, switched off (Foxy, 13 Dec)

A wallet that broke a bot rule (more than 40 pages in one window, or more than 25 000 rows in the year) can be kept as `bot:2026:<wallet>` in the shared cache to the end of the year, so the next recap with it costs no calls (audit M1). It is a new fact about a wallet, so it is **off** until the privacy page names it: `KEEP_BOT_VERDICTS=1` on the server switches it on, anything else leaves it off. Off, nothing is written and a bot wallet is read again as before. A cache that cannot be read or written only means the wallet is read again.

## 26. Telegram alerts (Foxy, 13 Dec)

`backend/src/alerts.ts`. Only with `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` on the server; without them nothing is sent and nothing is counted. A message carries numbers only, never a wallet, an account or the token. Each kind at most once an hour (over all server instances, through the shared cache; two at the same moment may both send). Telegram failing, or the counts failing, never touches a recap.

| Kind | Level (Claude's proposal, approved by Foxy on 13 Dec) |
|---|---|
| Calls of the UTC day | 50 %, 80 %, 100 % of 125 000, each once a day, only the highest passed |
| Calls of the month | 70 %, 90 % of 470 000, each once a month |
| Waiting line started | the first recap that waits for 00:00 UTC, once a day |
| Signed in wallets past their 1 000 calls of the day | 3 or more that spent in the last hour |
| New accounts | 100 or more whose first recap was asked for in the last hour |
| 429 from Coingecko | 20 in 5 minutes in one server instance |
| Failed recaps | 10 or more and at least 10 % of the recaps asked for in the last hour |

- The counts come from the database (`alert_counts`, `backend/supabase/2026-12-alerts.sql`), at most every 5 minutes for each server instance, as recaps start and end. "New account" is a wallet with no older recap kept; the database keeps no list of accounts.
- The 429s are counted in the server instance that got them, not in the database.

## 27. Sign in without a database write per nonce, and a body limit (Foxy, 13 Dec)

- `/auth/challenge` writes nothing. The nonce is made by the server: 32 random hex, the expiry in ms (12 hex), a keyed hash of both (32 hex, the session secret with a `nonce:` prefix), 76 letters and digits in all. Before, every ask was a row in the database, and anyone may ask.
- `/auth/verify` checks the hash and the expiry (5 minutes) and then the wallet's signature. Only after a good signature it writes that the nonce is used (`cache_claim`, one row of `cache`, kept a minute past the expiry, removed by `daily_cleanup`): a nonce works once, also for two sign ins at the same moment. A database that cannot write it: no session.
- Nonces of the old kind (32 hex, kept in the database), asked for just before the deploy, still work once. That path can go after 13 Dec.
- Every route refuses a body over 16 KB with 413 `request too large`, also one sent without its length. The biggest real body, a sign in, is about 1 KB.
- SQL: `backend/supabase/2026-12-nonce-claim.sql`, before the push.
- Not tried: a 76 character nonce in the wallet's sign in sheet on the Seeker. The sign in message standard sets no upper length, but look at it once on the phone after the deploy.

## 28. Recap's own host: recap.purrfolioapp.com, version code 4 (14 Dec)

The dApp Store sent Recap back twice because the Seeker wallet showed `purrfolioapp.com` when the app connected: that is the website of the publisher's other app, Purrfolio. The reviewer confirmed on 14 Dec that `recap.purrfolioapp.com` would pass.

Why a subdomain and not the name: the Seeker wallet does not show `identity.name`. Its "Application" row shows an icon and the host of `identity.uri`. Sending the name "Recap" from version code 3 changed nothing. Wallets tie an app to its host through `https://<host>/.well-known/assetlinks.json` (package and signing key), and the one on `purrfolioapp.com` names only `app.purrfolio.native`.

What changed:
- Website (its own repo, done before this): `recap.purrfolioapp.com` serves the Recap page, `/terms.html`, `/privacy.html`, `/favicon.ico`, `/icon.png` and an `assetlinks.json` for `app.purrfolio.recap` with our key. The old addresses on purrfolioapp.com redirect there (308). Section 5 of the terms names the new host.
- Server: `POST /auth/challenge` takes an optional body `{ host }`. `recap.purrfolioapp.com` gets a challenge for itself; no body, no host or any other host gets `purrfolioapp.com`, so builds 1 to 3 work unchanged. `verifySignIn` takes both hosts and no other. The list is `SIGN_IN_DOMAINS` in `backend/src/auth.ts`; `SIGN_IN_DOMAIN` is no longer read (it may still sit on Vercel, unused). The nonce mac covers the host the nonce was asked for, so a message that names the other host is refused as "nonce unknown or expired" (decided in the test). The first host keeps the mac of before, so nonces asked for just before the deploy kept working.
- App: `AppConfig.identity` is `{ name: 'Recap', uri: 'https://recap.purrfolioapp.com', icon: 'favicon.ico' }`, `api.challenge()` sends `host: 'recap.purrfolioapp.com'`, Terms and Privacy open the subdomain, "Copy link" copies `https://recap.purrfolioapp.com` (Foxy, 14 Dec). Version code 4. The waiting screen ("Daily limit reached.") and the three refusal notes ship for the first time; Foxy approved their wording on 14 Dec.

Checked on 14 Dec:
- The subdomain: `assetlinks.json` answers 200 as `application/json` with no redirect; the fingerprint is the one `apksigner` prints for builds 3 and 4; Google's Digital Asset Links API returns the same statement; `purrfolioapp.com`'s file is unchanged; icons, pages and the redirects answer.
- Live server after the push: `/health` 200; `/auth/challenge` with `{"host":"recap.purrfolioapp.com"}` returns the new host, without a body the old one. Backend tests 213 and `tsc` pass; app tests 86 and `tsc` pass.
- The APK of these checks (`purrfolio-recap.apk`, before the music came back): `apksigner verify` passes, one signer `43c3934f...ac3eb2aa`, package `app.purrfolio.recap`, version code 4, `allowBackup=false`, no sound files, permissions the same as build 3 (`INTERNET`, `ACCESS_NETWORK_STATE`, `DETECT_SCREEN_CAPTURE`).
- On the Seeker, with the signed APK (the development build had another key and was uninstalled with Foxy's yes): the wallet's "Application" row reads `recap.purrfolioapp.com` (full text read from the screen's accessibility tree; the sheet cuts it to "recap.purrfolio..."), on the wallet list and on the sign in screen. No warning about an unverified app. Foxy signed, the app was signed in and a recap opened.

Not as hoped, or not checked:
- With `favicon.ico` the row showed a generic globe; solved with `icon.png`, see below.
- Whether the store's reviewer passes it: only the next review tells.

**Music back in build 4 (Foxy, 14 Dec, after the checks above).** Foxy: the approval for the songs came, both go into build 4. `mobile/features/music/tracks.ts` has the two files again (`loading-elevator.mp3` on the loading screen, `story-solana.mp3` from the intro on) and `MODIFY_AUDIO_SETTINGS` is out of `blockedPermissions` in `mobile/app.json` (`expo-audio` needs it, see section 18). This ends the open question of section 19 about the files in the repo. The final build 4 was rebuilt and signed with the same key; its checks are below.

- The final APK (about 56 MB): `apksigner verify` passes, one signer `43c3934f...ac3eb2aa`, package `app.purrfolio.recap`, version code 4, `allowBackup=false`. Two sound files, the same bytes as the two files in `mobile/assets/music` (SHA-256 compared). Permissions: those of build 3 plus `MODIFY_AUDIO_SETTINGS`, nothing else.
- On the Seeker (installed over the first build 4, same key, so the sign in stayed): Foxy heard both songs, and the phone's audio service showed a media player of the app's process playing.
- The elevator music is royalty free: its author's upload says anyone may use it and asks only for credit (Foxy showed it, 14 Dec). The record's pill credits "Nassau of Lyrailie". The Solana song: Maurice said yes (Foxy, 14 Dec).

**The icon in the wallet's sheet (14 Dec).** With `icon: 'favicon.ico'` the "Application" row showed a generic globe. With `icon: 'icon.png'` (the 192 px PNG at `https://recap.purrfolioapp.com/icon.png`) it shows Recap's "2026" icon next to `recap.purrfolio...`: checked on the Seeker after Foxy signed out and tapped sign in again. Likely the wallet does not read `.ico`. The final build 4 carries `icon.png`; same key, version code 4, the same two sound files and the same permissions as the music build.

## 29. Fixes after the metrics check (Foxy, 14 Dec)

The check is `docs/audits/metrics-check-2026-12.md` (findings N1 to N24). Foxy picked five fixes and approved every English line below. Story version 16.

### "You were early" and Scout (N1, N6)

The first number is still the weekly reading closest to the buy, and the note under the data source stays "Based on the closest weekly snapshot". What changed is what the screen dares to say (`EarlyKind` in `backend/src/story-early.ts`, the words in `mobile/features/recap/story-texts.ts`):

| Situation | When | Gold line | Warm line | Line under the chart | Scout |
|---|---|---|---|---|---|
| early | holders grew 10 times or more, and under 5,000 wallets held the token at the buy | "you got in early on" | "You saw it before the crowd did." | "from {N} holders to {M}" | yes |
| wave | grew 3 times or more, but 5,000 or more held it at the buy, or it grew under 10 times | "you were there as it grew" | "Not first, but not late either." | "from about {N} holders to {M}" | no |
| had | the wallets sold the token this year before they first bought it (an airdrop, a transfer, a bag from last year) | "you already had" | "It found you before you bought it." | "{M} holders today" | no |

- "had" has no growth disc and no "You" dot on the chart: nobody knows when the token came.
- When several tokens fit, the better situation wins (early, then wave, then had), inside one situation the biggest growth.
- **$SKR never gets the screen**, by its mint address `SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3` (`NEVER_EARLY`; a ticker can be copied). Nearly every Seeker owner got it in the airdrop of 20 January 2026, so "early" is never true for it. Its first weekly reading (228 holders) is from the day before the airdrop, the next one says 30,757: a wallet that bought in the first days was told "you found $SKR at 230 holders" and got a Scout card. With $SKR out its Scout card is gone too, and its holders chart is no longer asked for.
- **A big coin from another chain (DNA group majors: $HYPE over Wormhole, WETH, cbBTC) gets no screen.** The holders are those of the wrapped coin on Solana. The same tokens are not named as the oldest or the youngest token in Crypto age (they still count for the average year); when every dated token is one of them they are named after all.
- The Scout card line is unchanged: "you found $X at {N} holders, now it has {M}".

### A leg under a dollar is not a traded token (N7)

A route can leave a few cents of a third token. A leg worth more than 0 and less than 1 dollar no longer counts as a traded token when the whole decision is 5 dollars or more (`tradedLegs` in `backend/src/story.ts`). It holds for the ranking of the most traded tokens, the traded tokens (Crypto age, Still standing, the card's "tokens traded"), the DNA and the first buys of "You were early". A leg without a price (0 dollars) stays: nobody knows what it was worth. The real case: 0.44 dollars of $RAY next to a 9 dollar sale made $RAY a pick and "Oldest 2021".

### Loaf and the DNA line (N4, N9)

- Loaf is the type of everyone no rule fits, so its line follows the active days: under 75 "a calm year, loaves know how to wait", 75 to 200 "no single habit ruled your year", over 200 "always around, never one habit". A card without the number of days says the middle line.
- The gold line of the DNA, when the year has no eras line: the biggest group has half of the trades or more "most of your trades went to", 35 to 49 percent "your biggest group was". Mixed stays "you tried a bit of everything", and an eras line still goes first.

### Longest hold: the wording only (N2, N5)

The recap sees the trades of the year of 5 dollars or more. A sale in pieces under 5 dollars, a transfer out or a bag from last year is not seen, so `held` only means that no sale of all of it was seen. The screen no longer says more than that:

- gold line "the one you did not let go" is now "your longest hold" (a hold of 30 days or more with no sale seen; otherwise "the longest you held on was" as before)
- the end of the gold reads "Still" / "holding?" instead of "Still held" / "today"
- Diamond Paw: "you held $X for 316 days", without "and never let go"
- the chart's accessibility label ends "to today: no full sale was seen" instead of "to today: you still hold it"

Not done (Foxy: not now): keeping the trades under 5 dollars as dust and counting the balance from them. `card.why.held` is still sent, the app no longer reads it.

### Trades of 5 dollars or more, and the day of the reading (N3, N10)

- Step 2 (the days and the mood) has the note "Trades of $5 or more" under the data source.
- "Not much data": "A recap needs at least 10 trades of $5 or more, on 5 different days in 2026. This recap counts your trades until Dec 14." Then, as before: "Did you use another wallet this year?" and "Add it and we count them together."
- The day comes from the server: a job with the status `not_enough_data` carries `readAt` (ms), the earliest moment its wallets were read. The time is kept with the wallet's year in the cache and in the job's `summary` (both are stored as JSON, so the database is unchanged and no wallet is read again). A wallet or a job stored before has none: the time the job was made stands in. The app shows it as a day on the phone's calendar; a server that does not send it leaves the sentence out.
