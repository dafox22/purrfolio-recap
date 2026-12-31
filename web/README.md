# Web Recap

The Recap for a computer: paste one Solana wallet, see its 2026, save the cards. No sign in, no wallet connection.

* `site/` the landing page, the store pop up, the phone page and the 404. Plain HTML, CSS and JS.
* `story/` the frame around the story. The screens are the app's own code from `../mobile`; `metro.config.cjs` swaps only what needs a phone (`story/shims/`).
* `headers.js` the security headers. The hosted site has to send the same ones.
* `serve.js` the local server. It passes only a few paths on to the backend.

## Run it on this computer

Install the packages of `mobile/` and `backend/` first. Then, in `backend/`, start the backend without the hosted database, alerts, push and seal (everything stays in memory):

```bash
npm run web
```

And in `web/`:

```bash
npm run build
npm start
```

Open http://localhost:4600. Every new recap uses the Coingecko key in `backend/.env.local`: the sample took 64 calls, a wallet with 676 trades 136.

## Checks

```bash
npm run check
npm test
```

## Before it is hosted

* The host is a Vercel project of its own with the root folder `web` and the variable `BACKEND_URL` (`https://` and the host of the backend). `vercel.json` runs `npm run host`, which writes the files, the headers of `headers.js` with HSTS, and the paths to the backend. `serve.js` is for one computer: it does not pass the visitor's address on, so behind it all visitors are one.
* `LEGAL_NAME` is the second variable: who runs Recap, for the four legal pages. The files here say `[NAME]`, because this repository is public. Without it nothing is built.
* The visitor's address was measured on the host on 31 Dec 2026: directly, through the site's rewrite to another deployment, and with made up headers, `x-real-ip` is the visitor's own address each time. Measure it again if anything is put in front of the site.
* The site is `recap.purrfolioapp.com`, the host of the Seeker app too. `terms.html`, `privacy.html`, `icon.png`, `favicon.ico` and `.well-known/assetlinks.json` belong to the app: its links, its wallet identity and the dApp Store use them. Do not rename or remove them. The pages of the web are `web-terms.html` and `web-privacy.html`.
* The limits for all visitors together are in `backend/src/web-stops.ts`.
