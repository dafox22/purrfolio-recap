// Reads a wallet's year and prints how its trade rows turn into decisions. Counts only: no
// addresses, no amounts. With no address it picks a few recent traders of $JUP.
// Run: npm run check:decisions -- <wallet address>

import { Coingecko } from '../src/coingecko.ts'
import { toDecisions } from '../src/decisions.ts'
import { MemoryStore } from '../src/store.ts'
import { kindFinder, Tokens } from '../src/tokens.ts'
import { BotCapError, fetchWalletYear } from '../src/trades.ts'

const apiKey = process.env.COINGECKO_API_KEY
if (!apiKey) throw new Error('COINGECKO_API_KEY is missing in .env.local')
const coingecko = new Coingecko({ apiKey })
const tokens = new Tokens({ coingecko, store: new MemoryStore() })

let wallets = process.argv.slice(2)
if (wallets.length === 0) {
  const body = await coingecko.get('/onchain/networks/solana/tokens/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN/trades')
  wallets = [...new Set<string>((body?.data ?? []).map((row: { attributes: { tx_from_address: string } }) => row.attributes.tx_from_address))].slice(0, 6)
}

for (const [index, wallet] of wallets.entries()) {
  const counter = { calls: 0 }
  try {
    const rows = await fetchWalletYear(coingecko, wallet, 2026, Date.now(), counter)
    const addresses = [...new Set(rows.flatMap((row) => [row.fromToken, row.toToken]))]
    const [facts, kinds] = await Promise.all([tokens.facts(addresses, counter), tokens.kinds(counter)])
    const decisions = toDecisions(rows, kindFinder(facts, kinds))
    const count = (type: string) => decisions.filter((decision) => decision.type === type).length
    const known = [...facts.values()].filter((token) => token.known).length
    console.log(
      `wallet ${index + 1}: rows=${rows.length} transactions=${new Set(rows.map((row) => row.txHash)).size} decisions=${decisions.length}` +
        ` (buy=${count('buy')} sell=${count('sell')} swap=${count('swap')} base=${count('base')} plans=${decisions.filter((decision) => decision.plan).length}` +
        ` several_tokens=${decisions.filter((decision) => decision.sold.length + decision.bought.length > 2).length})` +
        ` not_own_rows=${rows.filter((row) => row.signer !== wallet).length} tokens=${addresses.length} known=${known} calls=${counter.calls}`,
    )
  } catch (error) {
    console.log(`wallet ${index + 1}: ${error instanceof BotCapError ? 'bot cap' : 'failed'} calls=${counter.calls}`)
  }
}
