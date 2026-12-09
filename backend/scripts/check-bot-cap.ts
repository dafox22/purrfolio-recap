// Runs the real year fetch on very busy wallets to see the bot cap at work.
// Run: npm run check:bot. Prints counts only: no key, no address.
// It picks wallets from the latest $JUP trades whose last 7 days already fill a whole page.

import { Coingecko } from '../src/coingecko.ts'
import { RECAP_YEAR } from '../src/recap-jobs.ts'
import { BotCapError, fetchWalletYear, MAX_PAGES_PER_WINDOW, PAGE_SIZE } from '../src/trades.ts'

const JUP = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const HOW_MANY = Number(process.argv[2] ?? 2)

const apiKey = process.env.COINGECKO_API_KEY
if (!apiKey) throw new Error('COINGECKO_API_KEY is missing in backend/.env.local')
const coingecko = new Coingecko({ apiKey })
const total = { calls: 0 }

const latest = await coingecko.get(`/onchain/networks/solana/tokens/${JUP}/trades`, total)
const signers = [...new Set<string>((latest.data ?? []).map((row: any) => String(row.attributes.tx_from_address)))]

let checked = 0
for (const wallet of signers) {
  if (checked >= HOW_MANY) break
  const week = await coingecko.get(`/onchain/networks/solana/wallets/${wallet}/trades?per_page=${PAGE_SIZE}`, total)
  if ((week.data ?? []).length < PAGE_SIZE) continue
  checked++
  const counter = { calls: 0 }
  const started = Date.now()
  try {
    const trades = await fetchWalletYear(coingecko, wallet, RECAP_YEAR, Date.now(), counter)
    const swaps = new Set(trades.map((trade) => trade.txHash)).size
    console.log(`busy wallet ${checked}: no cap, rows=${trades.length} swaps=${swaps} calls=${counter.calls} ms=${Date.now() - started}`)
  } catch (error) {
    if (!(error instanceof BotCapError)) throw error
    console.log(`busy wallet ${checked}: cap hit (${MAX_PAGES_PER_WINDOW} pages in one window), calls=${counter.calls} ms=${Date.now() - started}`)
  }
  total.calls += counter.calls
}
console.log(`wallets checked: ${checked}, Coingecko calls in total: ${total.calls}`)
