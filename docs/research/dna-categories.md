# DNA groups: which Coingecko categories exist

Research of 9 Dec 2026, done on the free keyless API (no credits used). The full list of 861 Coingecko coin categories is in `coingecko-coin-categories.json`.

## Two category systems

1. **Onchain tags** (GeckoTerminal), from Token Info: `categories` and `gt_category_ids`. Every Solana token can have them, also tokens that are not listed on Coingecko. They are mostly meme tags.
2. **Coin categories** (Coingecko), from `/coins/{id}` field `categories`. Only for tokens with a `coingecko_coin_id` (Token Info and tokens/multi both return it). These cover sectors: DePIN, AI, DeFi, gaming, RWA and so on. They also carry noise that the mapping must ignore: "... Ecosystem", "... Portfolio", "... Index", "Made in USA".

The DNA needs both. Listed tokens get their group from the coin categories. Unlisted tokens (most pump.fun coins) only have onchain tags.

## What real tokens return

| Token | Onchain tags | Coin categories (noise removed) |
|---|---|---|
| $POPCAT | Animal, Cat, Murad Picks | not fetched (rate limit) |
| $MEW | Cat, Animal, Dog, Someones Thing, In A Something | not fetched |
| $WIF | With Something, Dog, Animal | not fetched |
| $BONK | Bonk Flippers, Charms Character | not fetched |
| $FARTCOIN | Pump Fun, Ai, Ai Agents, Nmurad Picks | not fetched |
| $TRUMP | Donald Trump, Us Presidential Election 2024, Charms Character | Meme, Solana Meme, PolitiFi, Trump-Affiliated |
| $JUP | Perpetuals Platforms | Decentralized Exchange (DEX), Decentralized Finance (DeFi), Perpetuals, Launchpad, Dex Aggregator, Exchange-based Tokens |
| $RAY | none | Decentralized Exchange (DEX), Decentralized Finance (DeFi), Yield Farming, AMM, Perpetuals, Launchpad |
| $PYTH | none | Infrastructure, Decentralized Finance (DeFi), Oracle, Analytics |
| $RENDER | none | Artificial Intelligence (AI), NFT, Metaverse, DePIN |
| $HNT | none | Communication, Internet of Things (IOT), Smart Contract Platform, DePIN, Proof of Stake (PoS) |
| $IO, $W, $JTO, wETH | none | not fetched |
| TSLAx | Tokenized Stocks | not fetched |
| $USDY | Someones Thing | not fetched |

## Proposed mapping (first group in this order wins, as in build-notes section 11)

| Order | Group | Coin category ids | Onchain tags |
|---|---|---|---|
| 1 | Cat coins | cat-themed-coins | Cat |
| 2 | AI agents | ai-agents, ai-agent-launchpad, ai-applications, ai-framework, ai-meme-coins, artificial-intelligence, defai | Ai, Ai Agents |
| 3 | DePIN | depin | |
| 4 | Real world assets | real-world-assets-rwa, rwa-protocol, rwafi, tokenized-stock, tokenized-products, tokenized-gold, tokenized-commodities, tokenized-treasuries, ondo-tokenized-assets and the other tokenized-* ids | Tokenized Stocks |
| 5 | Gaming | gaming, on-chain-gaming, gaming-utility-token, gaming-governance-token, gaming-platform, gaming-marketplace, game-studio and the *-games ids | |
| 6 | DeFi | decentralized-finance-defi and the DEX, lending, yield ids | Perpetuals Platforms |
| 7 | Infrastructure | infrastructure, oracle, bridge-governance-tokens, cross-chain-communication, data-availability | |
| 8 | Majors from other chains | bridged-wbtc, bridged-weth, tokenized-btc, wrapped-tokens, bridged-tokens | |
| 9 | Memecoins | meme-token, solana-meme-coins, dog-themed-coins and the other meme ids | Dog, Animal, Pump Fun and other launchpad tags |
| left out | SOL, liquid staking, stablecoins | liquid-staked-sol, liquid-staking-tokens, stablecoins and the stablecoin ids | |

## Things the order does to real tokens (Foxy should know)

- $RENDER has AI and DePIN, so it counts as AI (order 2 beats order 3).
- $FARTCOIN has "Ai Agents" and "Pump Fun", so it counts as AI, not as a memecoin.
- $PYTH has DeFi, Infrastructure and Oracle, so it counts as DeFi. Infrastructure will rarely win, because most infra tokens are also tagged DeFi. Moving Infrastructure above DeFi would fix that.
- $MEW is tagged Cat and Dog: it counts as a cat coin.
- An unlisted pump.fun coin with only a launchpad tag or no tag at all: proposal is to count it as a memecoin when it has a launchpad tag, and as "Other" when it has nothing. This decides how often the 70% rule skips the DNA screen and must be measured on real wallets.

## Cost

- Onchain tags come with Token Info, which the pipeline calls anyway for the holder count.
- Coin categories need one more source. Two ways, both cheap with the shared cache: `/coins/{id}` once per listed token (cached for days), or `/coins/markets?category=<id>` once a day per category id to build the member lists. Decide after the wallet trades test, with real token counts.

## Crypto age note

`genesis_date` was empty for $JUP, $HNT, $PYTH, $RENDER, $RAY and $TRUMP. It is mostly filled for old layer 1 coins. So for almost every Solana token the age will come from the oldest pool date, as Foxy's rule allows.
