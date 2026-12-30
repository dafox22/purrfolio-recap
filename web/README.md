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
* On a preview deployment, look at `x-real-ip` in the backend: through the site's rewrite, directly, and with a made up `x-real-ip`. It has to be the visitor's address each time, or the limits per visitor do not work.
* The limits for all visitors together are in `backend/src/web-stops.ts`.
