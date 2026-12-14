# The Recap website: the text of its three pages

This file is the repo's copy of the text on recap.purrfolioapp.com: the terms of use, the privacy page and the app's page. The website lives in another repo and is edited by the AI that is connected to it. When the app or the server changes what a page says, change the text here first, then give that AI the changed sentences. Compared word for word with the live pages on 14 December 2026. Not legal advice.

## The pages

1. `https://recap.purrfolioapp.com/terms.html` with the text under "PAGE 1" below.
2. `https://recap.purrfolioapp.com/privacy.html` with the text under "PAGE 2" below.
3. `https://recap.purrfolioapp.com/` with the content under "PAGE 3" below. This address is the "App Website" in the dApp Store.

The first addresses on purrfolioapp.com (`/recap`, `/recap-terms.html`, `/recap-privacy.html`) redirect to these three. The Purrfolio `terms.html` and `privacy.html` carry one line under their version line: "Looking for Purrfolio Recap? It is a separate app with its own terms and privacy page.", linked to pages 1 and 2.

## Waiting for the website

Two sentences of the privacy page below are ahead of the live page (Claude, 14 Dec, found by checking the pages against the code). The live page is still version 2026-12-13 without them. Take this section out when they are live.

- Section 4, the first sentence, new part: "whether the wallet you signed in with was left out of your Recap for trading like a bot". The app keeps this next to the sign-in (`mainSkipped` in `mobile/features/session/session-provider.tsx`).
- Section 10, the last paragraph, new sentence: "If your wallet cannot add another one, we will agree on another way with you." Since 13 Dec a wallet can add one other wallet, or ten with a Seeker Genesis Token, so not everyone can add the address we send.
- The version line of the privacy page is the day of this change. If the website gets the change on another day, put that day here too.

## Rules for a change

- The two legal pages are built like the Purrfolio `terms.html` and `privacy.html`: same layout, fonts, colours, heading style and footer.
- The legal text goes in word for word. Do not shorten it, reword it, translate it or add to it. If something looks wrong, stop and ask Foxy instead of fixing it yourself.
- Where the text says `[NAME]`, the page has the publisher's name exactly as it stands in section 2 of the Purrfolio `terms.html`. The text below leaves it out on purpose, because it lives in a public repository.
- Cross references are links: "the privacy page" and "the terms of use" link to the Recap pages, never to the Purrfolio ones.
- A change of the text gets a new version line with the day of the change.
- No trackers, analytics, cookie banners, sign-up forms or anything that collects data on these three pages.

---

## PAGE 1: terms.html

Title of the page: Purrfolio Recap terms of use

# Purrfolio Recap terms of use

Version 2026-12-14. Last changed 14 December 2026.

## 1. The short version

Purrfolio Recap shows you your year on Solana as a story, told by Mittens the cat. It is free. There are no paid plans and nothing to buy. It reads public data about the wallets you give it and never touches your money. Nothing in the app is financial advice. If you choose to seal your goal onchain, it becomes public on Solana for good. You use the app at your own risk.

## 2. Who we are

Purrfolio Recap is run by [NAME], a private person in the Czech Republic ("we", "us"). You can reach us at purrfolioapp@gmail.com. These terms are an agreement between you and us about using the Purrfolio Recap app for Android and its server (together "Recap").

Recap is a separate app from Purrfolio. Purrfolio has its own terms and its own privacy page. What they say about Purrfolio does not describe Recap.

## 3. Accepting these terms

By signing in to Recap you agree to these terms. If you do not agree, please do not use Recap.

The privacy page explains how your data is used.

## 4. Who can use Recap

- You must be at least 18 years old.
- You must be allowed to use crypto apps where you live. You are responsible for following your local laws, including tax rules.
- You must not use Recap if you live in or are in a country or region under a full embargo of the European Union or the United States, or if you are on a sanctions list of either.
- You may add other wallet addresses to your Recap only if they are yours or you have the owner's permission.
- One wallet can start five new recaps a day, and its recaps can use at most 1,000 calls to Coingecko a day. A wallet that holds a Seeker Genesis Token can add ten different wallets in total; any other wallet can add one.
- Recap is offered through the Solana dApp Store, in English.

## 5. Your wallet, and what Recap asks you to sign

You sign in by signing a short message with your Solana wallet. The message says it is for Purrfolio Recap at recap.purrfolioapp.com. It costs nothing and sends no transaction.

Recap asks your wallet for a transaction in one case only: when you tap "Seal it onchain" at the end of your story (section 6). That transaction only writes a short note. No $SOL and no token moves, and nothing is approved. You can always choose "Just set my goal" instead, and nothing is signed.

Recap never asks for your recovery phrase or private key, never asks you to send money or tokens, and never contacts you outside the app. It sends no notifications and no email. Anyone who asks you for these things in Recap's name is not us.

You are responsible for your phone, your wallet and keeping them safe. Your wallet app (for example Seed Vault on the Seeker) is made by someone else and has its own terms.

## 6. Sealing your goal onchain

At the end of your story you can pick one goal for 2027. You can keep it on your phone only, or seal it.

If you seal your goal onchain, the goal and your wallet address are written to the public Solana blockchain in a transaction your wallet signs. A sealed goal is public on Solana and cannot be changed or deleted, by you or by us.

- A wallet can seal one goal. Think before you tap.
- The app tells you that the goal becomes public before your wallet opens.
- The goal is yours and a promise to yourself. It is not a contract, a bet or an order to buy or sell, and nobody owes anybody anything because of it.
- A goal in your own words must keep to the rules in section 10. The app only lets through letters and a few marks, six words at most.
- We pay the network fee for you. This is a courtesy. We may limit it or switch sealing off at any time, for example when the wallet that pays the fee is empty.
- We keep a note of your sealed goal so that a later Recap, or the Purrfolio app, which is run by the same person, can show it to you again. We do not promise that it will.

## 7. Not financial advice

Recap looks back at what your wallets did. The cat, its lines, your type, your DNA, your goal and every number in the app are for your own reflection and for fun. They are not investment, financial, legal or tax advice and not a recommendation to buy, sell or hold anything. Crypto is risky and you can lose all of the money you put in.

## 8. Numbers and labels can be wrong

Everything in your story is worked out by a program from public blockchain data and market data of Coingecko. That data can be late, missing or wrong. Trades can be missing or counted wrongly, and some tokens have no price, name or picture. Recap reads each wallet once in 2026. Trades made after that day are not in your story, and numbers such as the holders of a token are from the day they were first read.

Labels such as "Still trading", "Gone", "You were early", your type and your DNA come from simple rules over that data. They are not a statement by us about any token, project or person. A wallet that trades like a bot gets no story, and a wallet with very little history gets a "Not much data" screen. The program decides this by counting trades.

Do not use Recap for taxes or for decisions about money. We are not responsible for decisions made on anything shown in Recap.

## 9. Sharing

Recap can make a picture of a story screen for you to share. A share picture never shows amounts of money, wallet addresses or wallet names. You decide whether and where to share it. What you post on X, Telegram or anywhere else is handled by that service under its own rules, and you are responsible for it.

## 10. Rules for what you put into Recap

The only words you can type into Recap are your own goal. It must not contain:

- anything illegal, or anything that promotes illegal acts;
- anything sexual or pornographic;
- hate or abuse against people because of who they are;
- threats, praise of violence, or encouraging self-harm or dangerous acts;
- false or misleading claims, scams, or pretending to be another person, a brand, Purrfolio or anyone official;
- other people's names or private information, or anything that breaks someone's copyright or trademark.

Never type a recovery phrase or private key anywhere in Recap. A goal that breaks these rules may be refused. We cannot remove a goal from Solana once it is sealed, so you alone are responsible for what you seal.

## 11. Fair use

We let you install and use the app on your own devices for your own personal use, as long as you keep to these terms. Please do not:

- try to break into Recap or its server, or get around its limits;
- use bots or scripts to sign in, make recaps, seal goals or load the server;
- pretend to be Purrfolio, us or another person, or use Recap to trick or bother other people.

The code of Recap is public on GitHub and can be used under the license named there. Mittens, the Purrfolio name, the art and the music are not part of that license and stay with us or their authors.

If you find a security problem, tell us privately at purrfolioapp@gmail.com and we will thank you.

## 12. Other people's names and data

Market and wallet data comes from the Coingecko API, and the app says "Powered by Coingecko". Recap is built for the Solana Seeker and offered in the Solana dApp Store. Recap is not made, sponsored or endorsed by Coingecko or by Solana Mobile, and the names of tokens and projects in your story belong to their owners. The music in the app stays with its authors, who are named in the app.

## 13. Stopping

Recap has no account to close. You can stop at any time: sign out, or uninstall the app, which removes everything Recap kept on your phone. The privacy page says what our server keeps, for how long, and how to have it deleted. A sealed goal stays on Solana.

We may refuse a wallet that breaks these terms or puts other people or Recap at risk.

## 14. Changes to Recap

Recap is a small project made for the turn of the year. We may add, change or remove features, limit how many recaps can be made, and we may stop Recap completely at any time. Older versions of the app can stop working when a new one comes out.

## 15. Our liability

Recap comes "as is". We do our best to keep it working and correct, but we do not promise that it is always available, free of mistakes or right about any number. As far as the law allows, we are not responsible for lost profits, trading losses, lost data or any indirect damage.

Nothing in these terms limits liability that the law does not allow us to limit. That includes harm we cause on purpose or by gross negligence, harm to a person's natural rights (such as life and health), and any right to compensation the law gives you as a consumer or as the weaker party. Nothing here takes away your rights as a consumer under the law of the country where you live.

## 16. The Solana dApp Store

You may have got Recap from the Solana dApp Store. These terms are between you and us only. Solana Mobile Inc. and its parent, subsidiary and related companies, officers, staff, agents, partners, suppliers and licensors (together "Solana Mobile") are not a party to these terms.

Solana Mobile is not responsible for Recap, its content, its support or any claim about it, and has no responsibility or liability to you in connection with Recap or with any blockchain program Recap relies on. Solana Mobile gives no warranty of any kind for Recap, which you use "as is" and at your own risk. To the fullest extent the law allows, Solana Mobile is not liable to you for any damage of any kind, direct or indirect, that comes from Recap.

Nothing in this section takes away rights that the law does not allow to be taken away (see section 15).

## 17. Changes to these terms

We may update these terms when the app, the law or our providers change. The version and date at the top show the latest one. Recap has no way to write to you, so the new text is published on this page. For an important change we publish it at least 30 days before it applies, unless the law or safety requires us to act sooner. If you do not agree, stop using Recap. It costs nothing.

## 18. Law and disputes

These terms follow Czech law. If you are a consumer in the EU, you also keep the protection of the mandatory rules of the country where you live. If we disagree about something, please email us first and we will try to sort it out. If that does not work, Czech courts decide, unless the law gives you the right to go to the courts of your own country. Where the law gives consumers out-of-court dispute resolution, the body for it in the Czech Republic is the Czech Trade Inspection Authority (ČOI, coi.gov.cz). If a court finds part of these terms invalid, the rest still applies.

## 19. Contact

[NAME], Czech Republic. Questions about these terms: purrfolioapp@gmail.com. For feedback about the app you can also write to @purrfolioapp on X. See also the privacy page.

---

## PAGE 2: privacy.html

Title of the page: Purrfolio Recap privacy

# Purrfolio Recap privacy

Version 2026-12-14. Last changed 14 December 2026.

## 1. The short version

Purrfolio Recap reads public data about the wallets you give it, never touches your money and never holds your keys. It asks your wallet to sign a sign-in message and, only if you tap "Seal it onchain", one transaction that writes a short note. It never asks for a recovery phrase and never contacts you outside the app.

Recap does not ask for your email, phone number or real name. It has no ads, no analytics or tracking tools and no notifications, and it never sells or shares your data for marketing.

Two things to know. To read your trades, our server sends your wallet addresses to Coingecko. And a goal you seal onchain is public on Solana and cannot be deleted.

Recap is a separate app from Purrfolio. This page is about Recap only.

## 2. Who is responsible for your data

Purrfolio Recap is run by [NAME], a private person in the Czech Republic, who is the controller of your data under the GDPR. Questions about your data: email purrfolioapp@gmail.com.

## 3. What the Recap server keeps

**Your recap.** When you open your Recap, the app sends the server the wallet you signed in with, the wallet addresses you added and your phone's time zone. The server reads the trades of those wallets for the year and works out your story. It keeps one record of this: the wallet you signed in with, the wallet addresses, the time zone, how far the work is, a few counts (trades, days with a trade, rows read), the wallet that was refused for trading like a bot, if there is one, and the finished story (the tokens, dates, counts and labels the app shows you). The raw list of your trades is not kept. The server keeps the trades of each wallet in a shortened form (for each trade: the time, the tokens, the amounts and the size in dollars), stored under the wallet's address. It reads a wallet from Coingecko once and then uses this copy for every Recap that includes that wallet, also one that someone else makes with it. When a wallet is refused for trading like a bot, the server keeps that finding under the wallet's address, so the wallet is not read again.

**Wallet addresses are public** and do not say who owns them. You may add only wallets that are yours or whose owner agreed. If someone made a recap with a wallet of yours and you want it gone, email us.

**Your sealed goal.** If you seal your goal onchain, the server keeps your wallet address, the year, the goal, the signature of the transaction and the time. A sealed goal is public on Solana and cannot be deleted. We also keep the goal, your wallet address, the transaction signature and the time on our server, so next year's Recap, or the Purrfolio app, which is run by the same person, can find your promise. Next to it the server keeps a counter of how many times your wallet was handed a seal to sign (ten at most).

**Limits.** To keep within the limits of our data provider, one wallet can start five new recaps a day, and its recaps can use at most 1,000 calls to Coingecko a day. A wallet that holds a Seeker Genesis Token can add ten different wallets in total; any other wallet can add one. For this the server keeps, next to the wallet you signed in with, one mark for each wallet you added (a keyed code made by the server; it shows how many different wallets you added, not which ones) and, for each day, how many calls to Coingecko the recaps of your wallet took. When all users together reach the day's limit, a new recap waits in line and starts by itself the next day. While it waits, the server keeps the same record as for any recap.

**Seeker Genesis Token.** When you sign in, the server asks our Solana node provider (Helius) whether your wallet holds a Seeker Genesis Token. The answer (yes or no) is written into your sign-in token on your phone. The server does not keep it.

**A goal you only set** ("Just set my goal") never leaves your phone.

**Short-lived security data.** A sign-in code that is used once.

**Counts.** The server counts, per day, how many recaps were made, how many were refused as bots, how many calls to Coingecko they took and how long the work took. A count is a day and a number. No wallet, device or IP address is stored with it.

**What you must give.** To get a Recap you need to sign in with a wallet. Without that the app cannot work. Adding more wallets, setting a goal, sealing it and sharing are up to you.

Recap has no account, no name, no profile, no friends list and no contact details of yours.

## 4. What stays on your phone

The app keeps on your phone: your sign-in token and when it ends (30 days after you signed in), whether your wallet holds a Seeker Genesis Token, the address of the wallet you signed in with, its .skr name if your wallet gave one, the wallet addresses you added, whether the wallet you signed in with was left out of your Recap for trading like a bot, and the goal you picked. They sit in the app's own storage. The app does not let Android include them in your phone's backup.

The .skr name is only used to greet you. It is not sent to the server.

The wallet connection of the Seeker (Seeker Connect) also keeps an authorization on your phone, so the app can reach your wallet again: a token from your wallet, your wallet's address and label, and what the wallet can do.

The app notices when you take a screenshot on a story screen, so it can offer a share picture. It cannot see your screenshots, photos or files. Share pictures are made on your phone and kept in the app's temporary storage; "Save" puts one into your phone's gallery. They never show amounts of money, wallet addresses or wallet names.

Sign out removes your sign-in. The wallet addresses you added and your goal stay until you remove them or uninstall the app. Uninstalling the app removes everything.

## 5. Why Recap uses it

- **To give you the Recap you asked for** (GDPR article 6(1)(b), the contract): signing in, reading the trades of your wallets, your story, your goal and, if you ask for it, sealing it and keeping the note of it.
- **To keep Recap safe and working** (article 6(1)(f), legitimate interest): the sign-in code, the counter of seals, the rule that refuses wallets that trade like bots, the daily count of Coingecko calls per wallet, the check for a Seeker Genesis Token, the finding that a wallet trades like a bot, the line for the next day, server logs and the daily counts, to stop abuse and to keep within the limits of our providers.

Recap does not use your data for ads or to build a profile of you for anyone else. Your type and your DNA are worked out for your own story only. Recap makes no automated decisions about you that have legal or similar effects. A program does decide whether a wallet gets a story (section 8 of the terms); if you think it got your wallet wrong, email us.

**Your right to object.** Where Recap uses your data on the basis of legitimate interest, you can object at any time for reasons that come from your own situation. Email purrfolioapp@gmail.com. It is free.

## 6. Who sees it

- You see your story.
- The person who runs Recap can reach the database to keep the app working, fix problems and answer your requests. They do not read your recap unless one of those jobs needs it.
- Other users see nothing of yours. While you wait, the app may show how many recaps are in line before yours. That is a number only.
- Coingecko receives the wallet addresses (section 7).
- A sealed goal can be seen by anyone, for good, together with the wallet that sealed it. That is how a public blockchain works.
- What you share, the people you share it with see.

Wallet addresses, balances and transactions are public on the Solana blockchain anyway. Recap only reads them and, for a sealed goal, adds one note. It cannot change or delete what is on chain.

## 7. Services that handle data for Recap

- **Vercel Inc.** (United States) runs the server. The Recap server's code runs in London, United Kingdom. Vercel's network receives every request, including your IP address.
- **Supabase Pte. Ltd.** (Singapore) holds the database, which is stored in London, United Kingdom. Its staff in Singapore and at Supabase, Inc. in the United States can reach it when support needs it.
- **Coingecko** (Gecko Labs Pte. Ltd., Singapore) is where all wallet and market data comes from. To read your trades, the Recap server sends Coingecko the wallet addresses of your Recap and the addresses of the tokens in them. Coingecko can see which addresses are asked for together. It does not get your IP address, time zone or goal from our server.
- **Token pictures** are loaded by your phone straight from the picture servers that Coingecko names for each token. Those servers see your IP address and which pictures you load, as with any picture on the web.
- **Solana.** For a seal, and to check for a Seeker Genesis Token when you sign in, the Recap server asks Helius (Helius Blockchain Technologies Inc., United States), our Solana node provider, about your wallet. Your wallet app sends the transaction itself. "View transaction" opens the public Solana Explorer in your browser.
- **Your wallet app** (Seed Vault on the Seeker, or another Solana wallet) shows you what you sign. It has its own privacy rules.
- **Email.** If you write to us, your message is handled by our email provider, Google (Gmail), under Google's own privacy rules. We keep it as long as it is needed to answer you and deal with the matter.
- **X and Telegram.** The app can hand a share picture to X, Telegram or another app on your phone when you ask it to. From there it is handled under that service's rules.
- **Alerts.** The person who runs Recap gets short alerts about the load of the server on Telegram. They carry counts only, never a wallet address.
- **The Solana dApp Store** is run by Solana Mobile Inc. (United States). It collects its own data about installs and use of the store under its own privacy policy. The Recap server sends Solana Mobile nothing about you. Its developer agreement lets it ask us for data about how Recap is used. It has not asked. If it does, this page will say so before anything about you is shared.

Recap uses these providers only to run the app. Through them data can reach the United Kingdom, the United States and Singapore:

- The United Kingdom is covered by an adequacy decision of the European Commission.
- For Vercel this rests on the EU-US Data Privacy Framework, under which Vercel Inc. is certified.
- Supabase handles data for Recap under its data processing agreement, which contains the EU Standard Contractual Clauses.
- With Coingecko we have neither in place. Coingecko gets only public wallet addresses and token addresses, sent by the Recap server, and handles them under its own API terms and privacy policy.
- With Helius we have neither in place. Helius gets only public wallet addresses and transaction signatures, sent by the Recap server, and handles them under its own terms and privacy policy.

Email us if you want a copy of these safeguards.

## 8. How long it stays

- **Your recap.** The newest finished recap of each set of wallets is kept until 31 December 2026 and removed in the first days of January 2027. A recap made after that is removed within 3 days. Older copies of the same recap, and recaps that failed, did not finish or had no story, are removed within 3 days.
- **The shortened trades of a wallet** are kept until 31 December 2026 and removed in the first days of January 2027. Trades read after that are removed within 2 days.
- **A finding that a wallet trades like a bot** is kept until 31 December 2026 and removed in the first days of January 2027. A finding made after that is removed within 3 days.
- **The daily count of Coingecko calls per wallet** is removed within 3 days.
- **A recap that waits in line for the next day** is kept while it waits, at most 40 days, and after that like any other recap.
- **The marks of the wallets you added** are kept until 31 December 2026 and removed in the first days of January 2027. A mark made after that is removed within 3 days.
- **Your sealed goal** on Solana stays for good. The note of it on our server, and the counter next to it, are kept until 31 December 2027 and removed in the first days of January 2028, or earlier if you ask.
- **Sign-in codes** work for 5 minutes and are removed within a day.
- **Your sign-in** on the phone ends after 30 days. Then the app asks for a new signature.
- **Request logs** at Vercel and Supabase are kept for a short time set by their plans, at most a few days. The lines our own server writes to the log carry counts only, never a wallet address.
- **The daily counts** hold no personal data and are kept as long as Recap runs.

## 9. How it is protected

Traffic between the app and the server is encrypted (HTTPS). The app never talks to the database directly: only the Recap server and the person who runs Recap can reach it. The server gives a recap only to the wallet that asked for it, and that wallet proved itself with a signature. The key for Coingecko is on the server only and never in the app. Recap never stores keys that could move your money, because it never has them.

## 10. Your choices and rights

You can remove added wallets and sign out in the app, and remove everything on your phone by uninstalling it.

Under the GDPR you also have the right to:

- ask what is stored about you and get a copy, also in a file you can take elsewhere;
- have wrong data fixed and have your data deleted;
- ask us to limit how your data is used;
- object to uses based on legitimate interest (see section 5);
- complain to the Czech data protection authority (Úřad pro ochranu osobních údajů, uoou.gov.cz) or the authority in your own EU country.

To use these rights, email purrfolioapp@gmail.com and tell us the wallet address. It is always free and we answer within one month. We can delete your recap, the kept trades of your wallets and the note of your sealed goal from our server. We cannot delete a sealed goal from Solana, and nobody can.

To check that a wallet is yours, we may ask you to add a wallet address we send you to your list in the app and open your Recap once. If your wallet cannot add another one, we will agree on another way with you. We will never ask for your recovery phrase, private key or a transaction.

## 11. Children

Recap is for adults only (18 and older) and we do not knowingly keep data about anyone younger. If you think a child has used Recap, tell us and we will delete what the server keeps.

## 12. Changes to this page

When what Recap keeps or who handles it changes, this page changes first. The version and date at the top show the latest one.

## 13. Contact

[NAME], Czech Republic. Questions about your data: purrfolioapp@gmail.com. See also the terms of use.

---

## PAGE 3: / (the app's website)

A simple page in the style of the home page of purrfolioapp.com, with no script and no form.

Content, in this order:

1. At the top: the app icon and the name **Purrfolio Recap**, and the links "Privacy" and "Terms".
2. One line: "Your year on Solana, told like a story."
3. A short paragraph: "Sign in with your wallet on a Solana Seeker and Mittens the cat walks you through your 2026: your first trade, your busiest days, the tokens you kept, your 2026 DNA, the type of trader you were and a card to share. At the end you pick one goal for 2027 and can seal it on Solana."
4. Three short points: "Free. Nothing to buy." / "Reads public data only. Never touches your money." / "No advice. The cat never tells anyone to buy or sell."
5. Four screenshots, the ones of the store listing: your card, every day, the DNA, the seal. None shows a wallet address, a name or an amount of money.
6. Where to get it. Until Foxy says the app is listed: the sentence "Coming to the Solana dApp Store." and no button. After that: "Get Purrfolio Recap in the Solana dApp Store on your Seeker.", as a button that opens `solanadappstore://details?id=app.purrfolio.recap`. This link only works on a phone with the dApp Store, so the sentence stays readable as plain text too.
7. Links, clearly visible: **Terms of use** (`/terms.html`) and **Privacy** (`/privacy.html`).
8. A line: "Powered by Coingecko", linked to `https://www.coingecko.com/en/api`. Under it, small: "Purrfolio Recap is not made, sponsored or endorsed by Coingecko or Solana Mobile."
9. A link back to Purrfolio: "Made by the maker of Purrfolio", linked to `https://purrfolioapp.com/`, and the contact purrfolioapp@gmail.com.
