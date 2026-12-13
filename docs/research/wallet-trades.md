# Wallet trades on Solana: endpoint check

Run on 9 Dec 2026 with the hackathon key: `cd backend && npm run check:trades`. About 11 credits per run.

## Result: it works for Solana

`GET /onchain/networks/solana/wallets/{address}/trades` returns Solana trades for 2026.

- Key: 500 calls per minute, 500,000 credits per month (`GET /key` reports the plan name as "Other").
- Three wallets that traded $JUP in the last 24 hours all returned rows: default window (last 7 days), a 30 day window and, for one of them, January 2026 (243 rows).
- pump.fun and PumpSwap trades are there (`pool_dex` values `pump-fun`, `pumpswap`), next to orca, raydium, raydium-clmm, meteora, meteora-dlmm-pro, zerofi, humidifi, byreal, bags-fm, saros-amm, pancakeswap-v3-solana, hadron, dexlab.
- Rows come newest first. A full page has 300 rows and `meta.next_cursor`.
- Fields: pool_address, pool_dex, block_number, block_timestamp, tx_hash, tx_from_address, kind, from_token_address, to_token_address, from_token_amount, to_token_amount, price_from_in_usd, price_to_in_usd, price_from_in_currency_token, price_to_in_currency_token, volume_in_usd, is_anomalous.

## What it means for the pipeline

- **One swap can be several rows.** A routed swap shows one row per pool it went through, all with the same `tx_hash` (seen: 2 to 5 rows per transaction). Group by `tx_hash` first.
- **Rows in one transaction are not always one route.** Seen: "SOL to $JUP" and "another token to USDC" in the same transaction. So do not just take the first and last row. Per transaction, add up what left the wallet and what came in per token; tokens that cancel out are only the route. What is left is the decision (sold X, bought Y).
- **`kind` is from the pool's point of view**, not the wallet's. Use `from_token_address` and `to_token_address` to tell a buy from a sell.
- **Bots exist.** One sampled wallet filled 300 rows in two days. Foxy's rule (9 Dec): a wallet that fills 50 pages (15,000 rows) in one 30 day window gets the bot screen and no recap. Checked on two very busy wallets with `npm run check:bot`: both hit the cap. The newest window is read first and alone, so the cap costs 50 calls (about 40 s). **Measured 13 Dec:** a bot caught by the year rule (25,000 rows, at least 84 pages) cost 85 and 94 calls. A stored bot job is given again for free; it is paid again only for another wallet set or after the job is cleaned up (2 days).
- An address with no trades in the window returns HTTP 200 with an empty list, not an error. The top traders of $JUP (from `top_traders`) had no trades at all in the windows tested, so that endpoint is no good for picking test wallets.

## Window facts (checked 9 Dec)

- `to` is exclusive: `from=2026-12-08&to=2026-12-09` returns the 8th only. **Only with dates.** With UNIX seconds both `from` and `to` are inclusive (checked 13 Dec: a row at second t comes with `from=t` and with `to=t`), so a row where two windows meet comes twice and is dropped once by its `id`.
- Anomalous rows are left out unless `include_anomalous=true` is sent (13 Dec: 7 of 241 rows of one day). The code does not send it, so `is_anomalous` is always false (audit, finding M3).
- `to` must not be in the future (HTTP 400), so the last window ends a minute before now.
- `from` and `to` take UNIX seconds or an ISO date (`YYYY-MM-DD` or `YYYY-MM-DDTHH:MM`). A full ISO time with seconds and Z is refused.
- A window of 30 days is fine, 31 days is HTTP 400.
- Every row has an `id`, used to drop doubles.

## Still to check

- `tx_from_address` for Jupiter DCA and limit orders. In this sample it was always the wallet itself. Needs a wallet that is known to use them.
- Holders chart coverage for small tokens.
- What the key answers when the monthly credits are used up.
