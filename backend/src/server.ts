// Purrfolio Recap backend. It holds the Coingecko key, checks wallet sign in and runs the recap
// jobs. Local run: npm run dev. Hosted: Vercel picks up the app this file exports.
//
// With SUPABASE_URL and SUPABASE_SECRET_KEY set, jobs, the cache and the shared Coingecko limit
// live in Supabase, so any number of function instances work as one server. Without them
// everything lives in this process's memory (local runs).

import { randomBytes } from 'node:crypto'
import { serve } from '@hono/node-server'
import { getConnInfo } from '@hono/node-server/conninfo'
import { waitUntil } from '@vercel/functions'
import { Hono } from 'hono'
import { Alerts } from './alerts.ts'
import { Auth } from './auth.ts'
import { Coingecko } from './coingecko.ts'
import { MemoryJobStore } from './job-store.ts'
import { Market } from './market.ts'
import { DAY_MAX_CALLS, MONTH_MAX_CALLS, OWNER_MAX_DAY_CALLS, RECAP_YEAR, RecapJobs } from './recap-jobs.ts'
import { FcmSender, type PushSender } from './push.ts'
import { createApp } from './routes.ts'
import { MemoryPromiseStore, Seals } from './seal.ts'
import { checkGenesisToken, SEEKER_CHECK_MS } from './seeker.ts'
import { FeePayer, SolanaRpc } from './solana.ts'
import { MemoryStore } from './store.ts'
import { connectSupabase } from './supabase.ts'
import { TokenInfos } from './token-info.ts'
import { Tokens } from './tokens.ts'
import { createWebRoutes } from './web-routes.ts'
import { mayKeep, WEB_DAY_MAX_NAMES, WEB_NAMES_POOL, webStops } from './web-stops.ts'

const hosted = Boolean(process.env.VERCEL)
let secret = process.env.SESSION_SECRET
if (!secret) {
  if (hosted) throw new Error('SESSION_SECRET is not set')
  secret = randomBytes(32).toString('hex')
  console.warn('SESSION_SECRET is not set: using a random one, sessions end when the server restarts.')
}
const apiKey = process.env.COINGECKO_API_KEY
if (!apiKey) console.warn('COINGECKO_API_KEY is not set: recaps are off.')

const supabaseUrl = process.env.SUPABASE_URL
const supabaseKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY
if (hosted && (!supabaseUrl || !supabaseKey)) throw new Error('SUPABASE_URL and SUPABASE_SECRET_KEY are not set')
const supabase = supabaseUrl && supabaseKey ? connectSupabase(supabaseUrl, supabaseKey) : null

const store = supabase?.store ?? new MemoryStore()
const jobStore = supabase?.jobs ?? new MemoryJobStore(Date.now, store)
// Telegram alerts: numbers only, at most one of a kind an hour. Off without both variables.
const alerts = new Alerts({
  token: process.env.TELEGRAM_BOT_TOKEN,
  chatId: process.env.TELEGRAM_CHAT_ID,
  cache: store,
  counts: () => jobStore.alertCounts(OWNER_MAX_DAY_CALLS),
  dayMaxCalls: DAY_MAX_CALLS,
  monthMaxCalls: MONTH_MAX_CALLS,
})
// "Your Recap is ready" (build 9): the Firebase service account JSON, set by Foxy in Vercel only.
// Without it, or with one that cannot be read, push is off and everything else works as before.
// Nothing of it is ever logged.
let push: PushSender | undefined
if (process.env.FCM_SERVICE_ACCOUNT) {
  try {
    push = new FcmSender({ serviceAccount: process.env.FCM_SERVICE_ACCOUNT })
  } catch (error) {
    console.warn(`FCM_SERVICE_ACCOUNT: ${error instanceof Error ? error.message : 'cannot be read'}. Push is off.`)
  }
}
const coingecko = apiKey ? new Coingecko({ apiKey, reserve: supabase?.reserve, onRateLimited: () => alerts.rateLimited() }) : undefined
// The $SOL line belongs to no recap: its calls are added to the day's count here (audit L2).
const market = coingecko ? new Market({ coingecko, store, usage: (calls) => jobStore.addUsage({ recaps: 0, botHits: 0, calls, ms: 0 }) }) : undefined
const jobs = coingecko
  ? new RecapJobs({
      coingecko,
      tokens: new Tokens({ coingecko, store }),
      market,
      infos: new TokenInfos({ coingecko, store, year: RECAP_YEAR }),
      cache: store,
      // With the stops of all web visitors together. The app's jobs go through it untouched.
      store: webStops(jobStore),
      mayKeep,
      markSecret: secret,
      // On Vercel the function may go on with the job after the answer is sent.
      background: hosted ? (work) => waitUntil(work) : undefined,
      // Off until the privacy page names it (Foxy, 13 Dec).
      keepBotVerdicts: process.env.KEEP_BOT_VERDICTS === '1',
      alerts: alerts.on ? alerts : undefined,
      push,
    })
  : undefined

// Sealing a goal onchain needs our fee payer. Without its key, or with a key that cannot be
// read, sealing is off and everything else works as before. The key is never logged.
let seals: Seals | undefined
const feePayerKey = process.env.SEAL_FEE_PAYER_KEY
if (feePayerKey) {
  try {
    seals = new Seals({
      feePayer: new FeePayer(feePayerKey),
      rpc: new SolanaRpc({ url: process.env.SOLANA_MAINNET_RPC_URL || 'https://api.mainnet-beta.solana.com' }),
      promises: supabase?.promises ?? new MemoryPromiseStore(),
      hasRecap: async (wallet, id) => {
        const job = await jobs?.get(id)
        return Boolean(job && job.owner === wallet && job.status === 'ready')
      },
      secret,
    })
  } catch (error) {
    console.warn(`SEAL_FEE_PAYER_KEY: ${error instanceof Error ? error.message : 'cannot be read'}. Sealing is off.`)
  }
}

// Vercel looks for the file that imports hono and exports the app: this one.
const app = new Hono()
// The Seeker Genesis Token check (src/seeker.ts) on the same node as the seal: Helius, set in
// SOLANA_MAINNET_RPC_URL; the public node only when that is empty. 3 s for the whole check: a slow
// node must not hold up a sign in or a recap; the answer is then "not known" and is asked for again.
const seekerRpc = new SolanaRpc({ url: process.env.SOLANA_MAINNET_RPC_URL || 'https://api.mainnet-beta.solana.com', timeoutMs: SEEKER_CHECK_MS })
const seeker = (address: string) => checkGenesisToken(seekerRpc, address)
const routes = createApp({
  auth: new Auth({ secret, store, seeker }),
  seeker,
  jobs,
  market,
  seals,
  daily: supabase?.daily,
  cronSecret: process.env.CRON_SECRET,
})
// The web Recap (src/web-routes.ts). Closed until WEB_RECAP=1 is set; the sample stays open.
app.route(
  '/web',
  createWebRoutes({
    open: process.env.WEB_RECAP === '1',
    secret,
    store,
    jobs,
    market,
    rpc: new SolanaRpc({ url: process.env.SOLANA_MAINNET_RPC_URL || 'https://api.mainnet-beta.solana.com', timeoutMs: 5_000 }),
    // Names of all visitors together, counted in the database: many servers, one number.
    mayAskName: async () => (await jobStore.ownerReserve(WEB_NAMES_POOL, 1, WEB_DAY_MAX_NAMES)).granted > 0,
    // On Vercel its own header. Measured on the host on 31 Dec 2026: a visitor cannot set it, and
    // it is the visitor's address behind the site's rewrite too (web/README.md).
    // On a machine of ours: the socket.
    clientIp: (c) => (hosted ? (c.req.header('x-real-ip') ?? null) : (getConnInfo(c).remote.address ?? null)),
  }),
)
app.route('/', routes)

export default app

// Listen on a port only when this file is run directly on a machine of ours.
if (!hosted && import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT ?? 8787)
  // HOST=127.0.0.1 keeps it to this computer (npm run web). Without it a phone on the same network can reach it.
  serve({ fetch: app.fetch, port, hostname: process.env.HOST || undefined }, () => console.log(`backend listening on http://localhost:${port}${supabase ? ' (data in Supabase)' : ''}`))
}
