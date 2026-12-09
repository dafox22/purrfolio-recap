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
- **Bots exist.** One sampled wallet filled 300 rows in two days. The cap of 20 pages per 30 day window (6,000 rows) will cut such wallets; decide with Foxy what the app says to them.
- An address with no trades in the window returns HTTP 200 with an empty list, not an error. The top traders of $JUP (from `top_traders`) had no trades at all in the windows tested, so that endpoint is no good for picking test wallets.

## Still to check

- `tx_from_address` for Jupiter DCA and limit orders. In this sample it was always the wallet itself. Needs a wallet that is known to use them.
- Holders chart coverage for small tokens.
- What the key answers when the monthly credits are used up.
