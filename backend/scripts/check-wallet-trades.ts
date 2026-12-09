// Checks that the Coingecko wallet trades endpoint returns Solana data for 2026.
// Run: npm run check:trades -- <wallet address> [more addresses]
// With no address it takes a few wallets that traded $JUP in the last 24 hours.
// The API key is read from .env.local and is never printed. Addresses are printed shortened.

const BASE = 'https://pro-api.coingecko.com/api/v3'
const KEY = process.env.COINGECKO_API_KEY
const JUP = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'

if (!KEY) {
  console.error('COINGECKO_API_KEY is empty. Paste the key into backend/.env.local first.')
  process.exit(1)
}

let calls = 0

type Json = Record<string, any>

async function get(path: string): Promise<{ status: number; body: Json }> {
  calls++
  const res = await fetch(BASE + path, {
    headers: { accept: 'application/json', 'x-cg-pro-api-key': KEY as string },
  })
  let body: Json = {}
  try {
    body = (await res.json()) as Json
  } catch {
    body = { parseError: true }
  }
  return { status: res.status, body }
}

const short = (a: string | null | undefined) => (a ? `${a.slice(0, 4)}..${a.slice(-4)}` : String(a))

function count<T>(items: T[], key: (item: T) => string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const item of items) out[key(item)] = (out[key(item)] ?? 0) + 1
  return out
}

async function checkWindow(wallet: string, from: string | null, to: string | null) {
  const range = from && to ? `from=${from}&to=${to}&` : ''
  const path = `/onchain/networks/solana/wallets/${wallet}/trades?${range}per_page=300`
  const { status, body } = await get(path)
  console.log(`\n  window ${from && to ? `${from} to ${to}` : 'default (last 7 days)'}: HTTP ${status}`)
  if (status !== 200) {
    console.log('  error body:', JSON.stringify(body).slice(0, 400))
    return
  }
  const rows: Json[] = (body.data ?? []).map((row: Json) => row.attributes ?? {})
  console.log(`  rows: ${rows.length}, next page: ${body.meta?.next_cursor ? 'yes' : 'no'}`)
  if (rows.length === 0) return

  const perTx = count(rows, (r) => r.tx_hash)
  const txCounts = Object.values(perTx)
  const multi = txCounts.filter((n) => n > 1).length
  console.log(`  swaps (distinct tx_hash): ${txCounts.length}, with more than one row: ${multi}, max rows in one tx: ${Math.max(...txCounts)}`)
  console.log('  kind:', count(rows, (r) => String(r.kind)))
  console.log('  dex:', count(rows, (r) => String(r.pool_dex)))
  const own = rows.filter((r) => r.tx_from_address === wallet).length
  console.log(`  tx_from_address is the wallet itself: ${own} of ${rows.length}`)
  const others = [...new Set(rows.filter((r) => r.tx_from_address !== wallet).map((r) => short(r.tx_from_address)))]
  if (others.length) console.log('  other signers (DCA, limit orders, bots):', others.slice(0, 6))
  const times = rows.map((r) => String(r.block_timestamp)).sort()
  console.log(`  first: ${times[0]}, last: ${times[times.length - 1]}`)
  console.log('  fields:', Object.keys(rows[0]).join(', '))

  const sample = { ...rows[0] }
  for (const k of ['tx_hash', 'tx_from_address', 'pool_address', 'from_token_address', 'to_token_address']) {
    sample[k] = short(sample[k])
  }
  console.log('  sample row:', JSON.stringify(sample))

  const routed = Object.entries(perTx).find(([, n]) => n > 1)
  if (routed) {
    console.log(`  one routed swap (${routed[1]} rows in one tx):`)
    for (const r of rows.filter((x) => x.tx_hash === routed[0])) {
      console.log(`    ${r.kind} ${short(r.from_token_address)} -> ${short(r.to_token_address)} on ${r.pool_dex}, $${Number(r.volume_in_usd).toFixed(2)}`)
    }
  }
}

async function main() {
  const usage = await get('/key')
  console.log(`key check: HTTP ${usage.status}`)
  if (usage.status === 200) {
    const u = usage.body
    console.log(`  plan: ${u.plan}, per minute: ${u.rate_limit_request_per_minute}, monthly credits: ${u.monthly_call_credit}, left: ${u.current_remaining_monthly_calls}`)
  } else {
    console.log('  body:', JSON.stringify(usage.body).slice(0, 300))
    process.exit(1)
  }

  let wallets = process.argv.slice(2)
  if (wallets.length === 0) {
    // Wallets that traded $JUP in the last 24 hours: they are certainly active right now.
    const recent = await get(`/onchain/networks/solana/tokens/${JUP}/trades`)
    console.log(`\nrecent trades of $JUP: HTTP ${recent.status}`)
    const rows: Json[] = (recent.body?.data ?? []).map((row: Json) => row.attributes ?? {})
    const perSigner = count(rows, (r) => String(r.tx_from_address))
    // Take signers with only a few trades in the sample, they are more likely people than bots.
    wallets = Object.entries(perSigner)
      .sort((a, b) => a[1] - b[1])
      .map(([address]) => address)
      .slice(0, 3)
    console.log(`  rows: ${rows.length}, distinct signers: ${Object.keys(perSigner).length}`)
    if (wallets.length === 0) {
      console.log('  no signer found, body:', JSON.stringify(recent.body).slice(0, 400))
      console.log('  pass a wallet address: npm run check:trades -- <address>')
    }
  }

  const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10)
  for (const wallet of wallets) {
    console.log(`\nwallet ${short(wallet)}`)
    await checkWindow(wallet, null, null)
    await checkWindow(wallet, day(30), day(0))
    await checkWindow(wallet, '2026-01-01', '2026-01-31')
  }

  console.log(`\nAPI calls made: ${calls}`)
}

main().catch((err) => {
  console.error('failed:', err instanceof Error ? err.message : err)
  process.exit(1)
})
