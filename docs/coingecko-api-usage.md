# How Purrfolio Recap uses the Coingecko API

Measured 13 Dec 2026, Coingecko Pro (Analyst plan: 500 calls a minute, 500,000 a month).

Purrfolio Recap turns a Solana wallet's 2026 into a short story: trades, days, longest hold, crypto DNA, "you were early", the market mood. All of it comes from the Coingecko API, read on our server. The phone never calls Coingecko and never sees the key.

## Endpoints and why

| Data | Endpoint | Calls |
|---|---|---|
| The wallet's 2026 trades | `onchain/networks/solana/wallets/{addr}/trades`, 12 windows of 30 days, 300 rows a page | 12 for an ordinary wallet |
| Did this wallet ever trade? | `onchain/wallets/{addr}/pnl?per_page=1` | 1, only when the newest window is empty |
| Token facts (symbol, price, liquidity, pool age) | `onchain/networks/solana/tokens/multi/{50 addresses}` | 1 per 50 tokens |
| Onchain tags and holders | `onchain/.../tokens/{addr}/info`, `.../holders_chart` | per token, shared |
| Coin categories, first price | `coins/{id}`, `coins/{id}/market_chart?days=max` | per listed coin, shared |
| What counts as SOL or a stablecoin | `coins/markets?category=…` (4 lists) | 5 a day for everyone |
| SOL's 2026 and the market mood | `coins/solana/market_chart/range`, `global/fear_and_greed_chart` | 2 a day for everyone |

## How calls are saved

- **Read once a year.** A wallet's trades are read once and kept until the end of 2026. Opening the recap again costs 0 calls.
- **One shared cache.** Facts of a token, its tags, holders, categories and first price are kept for everyone, from 12 hours up to the end of the year. While they are kept, the next person who traded $BONK pays nothing for $BONK.
- **Singleflight.** When many recaps need the same token at the same moment, it is fetched once and everyone waits for that one answer. A failed fetch is never stored as "empty".
- **Shared batches.** Recaps that run at the same time share one `tokens/multi` call of up to 50 addresses.
- **Quiet wallets.** When the newest month is empty, one PnL call tells whether the wallet ever traded. If it never did, the other 11 windows are not read (2 calls instead of 12).
- **Bots stop early.** The bot rule (25,000 rows a year, or 40 pages in one month) is counted while the pages come in, so no page is fetched past it: 85 instead of 94 calls for a bot.

## Credit stops

- One recap: at most 1,000 calls. The heaviest of 5,000 simulated recaps took 123.
- One signed in wallet: at most 5 new recaps and at most 1,000 calls per UTC day over all its new recaps. Past it a new recap is refused for that day; recaps it already has are still shown.
- Added wallets: a signed in wallet that holds a Seeker Genesis Token may add up to 10 other wallets, any other wallet none. One recap takes at most 10 wallets. The server checks the token on Solana at sign in and keeps the answer only in the signed session token. When Solana does not answer, nothing is decided and the app asks again.
- The example recap is open without a sign in (`GET /example`). It is one fixed wallet with the stops of one signed in wallet for all visitors together, and once it is ready it costs 0 calls.
- A wallet without a Seeker Genesis Token starts a new recap only while the day's and the month's calls are under 60 % of the stops below. Past that its recap waits for the next day, so the rest is kept for Seeker owners. A recap whose wallets were all read before is never held back by this.
- One UTC day: 125,000 calls. A recap asked for after that is not refused: it waits in line and starts by itself at 00:00 UTC, first asked first.
- One month: 470,000 calls, below the plan's 500,000. Past it no new recap starts; every stored recap is still shown.
- Every call counts, also the shared ones and the daily lists.
- Alerts: the server can send numbers only (never a wallet) to the team's Telegram when the day or the month passes set shares of its stop, when the waiting line starts, or when Coingecko answers 429 many times in a row.

## Numbers

Simulation of 5,000 recaps through the production code, on recorded Coingecko answers (token tags, holders and first prices partly synthetic), a heavier crowd than today's users:

| | Before (13 Dec, start of the work) | Now |
|---|---:|---:|
| Calls per recap, first 100 recaps (cold cache) | 67.4 | 51.7 |
| Calls per recap, over 5,000 recaps | 25.7 | 24.1 |
| p50 / p95 / p99 calls per recap | 19 / 85 / 94 | 18 / 84 / 85 |
| `tokens/multi` calls for 5,000 recaps | 3,435 | 980 |
| Recaps a day within the day stop | ~1,550 | ~5,200 |

Shared cache hit rate over 5,000 recaps: 97 % for token facts, 91 % for token info. Every one of the 5,000 stories came out the same before and after (deep compare). In production on 10 Dec, 17 recaps took 23 calls each on average.
