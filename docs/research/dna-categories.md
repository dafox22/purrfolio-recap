# DNA groups: Coingecko categories and the mapping

Research of 9 Dec 2026. The rules live in code: `backend/src/dna.ts`, tested by `backend/test/dna.test.ts` against real API answers in `backend/test/fixtures/dna-samples.json`. The full list of 861 Coingecko coin categories is in `coingecko-coin-categories.json`.

## Two category systems

1. **Onchain tags** (GeckoTerminal), from Token Info: `categories`. Every Solana token can have them, also tokens that are not listed on Coingecko. They are mostly meme tags.
2. **Coin categories** (Coingecko), from `/coins/{id}` field `categories`. Only for tokens with a `coingecko_coin_id` (Token Info and tokens/multi both return it). These cover sectors: DePIN, AI, DeFi, gaming, RWA and so on.

The DNA uses both. Chain, fund and index categories ("Solana Ecosystem", "Multicoin Capital Portfolio", "GMCI Index", "Made in USA") are ignored.

## Order (Foxy, 9 Dec 2026). The first group that matches wins.

| Order | Group | Coin categories | Onchain tags |
|---|---|---|---|
| 1 | Cat coins | Cat-Themed | Cat |
| 2 | Memecoins | Meme, every "... Meme" (Solana Meme, AI Meme, IP Meme), every "...-Themed" (Dog-Themed, Frog-Themed), PolitiFi, Murad Picks | Dog, Animal, Frog, Wojak, Meme, Murad Picks, and every pump.fun token |
| 3 | DePIN | DePIN | DePIN |
| 4 | AI agents | AI Agents, AI Agent Launchpad, AI Applications, AI Framework, Artificial Intelligence (AI), DeFAI | Ai, Ai Agents |
| 5 | Real world assets | Real World Assets (RWA), RWA Protocol, RWAfi, every "Tokenized ..." except Tokenized BTC, Ondo Tokenized Assets, the stock ecosystems (xStocks and others) | Tokenized Stocks |
| 6 | Gaming | Gaming (GameFi), On-chain Gaming, Play To Earn, Game Studio, every "Gaming ..." and "... Games" | Gaming |
| 7 | Infrastructure | Infrastructure, Oracle, Bridge Governance Tokens, Cross-chain Communication, Interoperability, Data Availability | |
| 8 | DeFi | Decentralized Finance (DeFi), Decentralized Exchange (DEX), Dex Aggregator, AMM, Lending/Borrowing Protocols, Yield Farming, Yield Aggregator, Perpetuals, Derivatives, Options, Liquid Staking Governance Tokens | Perpetuals Platforms |
| 9 | Majors from other chains | Bridged WBTC, Bridged WETH, Bridged WBNB, Bridged WAVAX, Bridged wstETH, Tokenized BTC, Wrapped-Tokens, Bridged-Tokens | |
| | Other | nothing matched | |
| | Left out before counting | wSOL, every "... Stablecoin", Stablecoins, Liquid Staking Tokens, Liquid Staked SOL | |

A token counts as pump.fun when it has the "Pump Fun" tag, the coin category "Pump.fun Ecosystem", launchpad details from tokens/multi, or a mint address that ends in "pump". A pump.fun token with no other label is a memecoin. A token with no label at all that is not from pump.fun goes to Other.

## Result for the tokens tested

| Token | Group | Onchain tags | Coin categories (ignored ones removed) |
|---|---|---|---|
| $POPCAT | Cat coins | Animal, Cat, Murad Picks | Meme, Solana Meme, Cat-Themed, Murad Picks |
| $MEW | Cat coins | Cat, Animal, Dog, Someones Thing, In A Something | Meme, Dog-Themed, Solana Meme, Cat-Themed, IP Meme |
| $BONK | Memecoins | Bonk Flippers, Charms Character | Meme, Dog-Themed, Solana Meme, 4chan-Themed |
| $WIF | Memecoins | With Something, Dog, Animal | Meme, Dog-Themed, Solana Meme |
| $FARTCOIN | Memecoins | Pump Fun, Ai, Ai Agents, Nmurad Picks | Meme, Solana Meme, AI Meme, Terminal of Truths |
| $AI16Z | Memecoins | Ai, Daosfun Launchpad, Ai Agents | Artificial Intelligence (AI), Meme, AI Agents, AI Framework |
| $TRUMP | Memecoins | Donald Trump, Us Presidential Election 2024, Charms Character | Meme, Solana Meme, PolitiFi, Trump-Affiliated |
| $PENGU | Memecoins | Nft, Charms Character | Meme, Solana Meme, IP Meme, Airdropped Tokens by NFT Projects |
| $RENDER | DePIN | none | Artificial Intelligence (AI), NFT, Metaverse, DePIN |
| $HNT | DePIN | none | Communication, Internet of Things (IOT), DePIN |
| $GRASS | DePIN | none | Artificial Intelligence (AI), DePIN |
| $IO | DePIN | none | Artificial Intelligence (AI), Internet of Things (IOT), DePIN |
| TSLAx | Real world assets | Tokenized Stocks | Tokenized Assets, Tokenized Stocks, Real World Assets (RWA) |
| $PYTH | Infrastructure | none | Infrastructure, Decentralized Finance (DeFi), Oracle, Analytics |
| $W | Infrastructure | none | Interoperability, Cross-chain Communication, Governance |
| $JUP | DeFi | Perpetuals Platforms | Decentralized Exchange (DEX), Decentralized Finance (DeFi), Perpetuals, Dex Aggregator |
| $RAY | DeFi | none | Decentralized Exchange (DEX), Decentralized Finance (DeFi), Yield Farming, AMM, Perpetuals |
| $JTO | DeFi | none | Decentralized Finance (DeFi), Liquid Staking Governance Tokens, Liquid Staking |
| wBTC (Wormhole) | Majors | none | Crypto-Backed Tokens, Wrapped-Tokens, Bridged-Tokens |
| wETH (Wormhole) | Majors | none | Bridged-Tokens |
| $USDY | left out | Someones Thing | Real World Assets (RWA), Tokenized Treasuries, Yield-Bearing Stablecoin, US Treasury-backed Stablecoin |

## Things Foxy should know

- **AI agents is now a small group.** Every tested AI token is caught earlier: $AI16Z and $FARTCOIN carry "Meme", so they are memecoins; $RENDER, $GRASS and $IO carry "DePIN". Only AI tokens with neither tag reach the AI group.
- **$USDY is left out** because Coingecko tags it "Yield-Bearing Stablecoin", although it is also RWA. Stablecoins are removed before counting.
- Onchain tags like "Someones Thing", "With Something", "Charms Character" or "Bonk Flippers" are not on the meme list, so a token that is not on Coingecko, not from pump.fun and has only such tags goes to Other. The real wallet tests should log unknown tags so the list can grow.
- Other meme launchpads (BONK.fun, Believe, Moonshot, daos.fun) are not treated like pump.fun yet.

## Cost

- Onchain tags come with Token Info, which the pipeline calls anyway for the holder count.
- Coin categories: `/coins/{id}` once per listed token (cached for days), or `/coins/markets?category=<id>` once a day per category to build member lists. Decide with real token counts.

## Crypto age note

`genesis_date` was empty for all 21 tested tokens. In practice the age comes from the oldest pool date (Foxy, 9 Dec: fine).
