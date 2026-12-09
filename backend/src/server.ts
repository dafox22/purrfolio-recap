// Purrfolio Recap backend. Run: npm run dev
// It holds the Coingecko key, checks wallet sign in and runs the recap jobs.

import { randomBytes } from 'node:crypto'
import { serve } from '@hono/node-server'
import { Hono, type Context } from 'hono'
import { Auth } from './auth.ts'
import { isSolanaAddress } from './base58.ts'
import { Coingecko } from './coingecko.ts'
import { Market } from './market.ts'
import { MemoryStore } from './store.ts'
import { Tokens } from './tokens.ts'
import { isTimeZone, RECAP_YEAR, RecapJobs, type Job } from './recap-jobs.ts'

export const MAX_WALLETS = 10

type Check = { ok: true; wallets: string[] } | { ok: false; status: 400; error: string }

// A wallet set: up to ten addresses, no repeats. Only the signed in wallet proved itself with a
// signature; the others are pasted public addresses. The signed in wallet may be left out of the
// set, for example when it trades like a bot and the user removes it.
function checkWallets(input: unknown): Check {
  const wallets: unknown[] = Array.isArray(input) ? input : []
  const clean = [...new Set(wallets.filter((item): item is string => typeof item === 'string' && isSolanaAddress(item)))]
  if (clean.length !== wallets.length) return { ok: false, status: 400, error: 'invalid or repeated address' }
  if (clean.length === 0 || clean.length > MAX_WALLETS) return { ok: false, status: 400, error: 'between 1 and 10 wallets' }
  return { ok: true, wallets: clean }
}

// What the phone may see of a job. Never the raw trades.
function publicJob(job: Job) {
  return { jobId: job.id, status: job.status, wallets: job.wallets.length, ...(job.status === 'bot' ? { botWallet: job.botWallet } : {}) }
}

export function createApp(options: { auth: Auth; jobs?: RecapJobs; market?: Market }) {
  const { auth, jobs, market } = options
  const app = new Hono()
  const session = (c: Context) => auth.readSession(c.req.header('authorization')?.replace(/^Bearer /, ''))
  const json = async (c: Context) => (await c.req.json().catch(() => null)) as Record<string, unknown> | null

  app.get('/health', (c) => c.json({ ok: true }))

  app.post('/auth/challenge', (c) => c.json(auth.createChallenge()))

  app.post('/auth/verify', async (c) => {
    const body = await json(c)
    const address = typeof body?.address === 'string' ? body.address : ''
    const signedMessage = typeof body?.signedMessage === 'string' ? Buffer.from(body.signedMessage, 'base64') : null
    const signature = typeof body?.signature === 'string' ? Buffer.from(body.signature, 'base64') : null
    if (!isSolanaAddress(address) || !signedMessage || !signature) {
      return c.json({ error: 'bad request' }, 400)
    }
    const result = auth.verifySignIn({ address, signedMessage, signature })
    if (!result.ok) {
      console.log(`sign in rejected: ${result.reason}`)
      return c.json({ error: result.reason }, 401)
    }
    console.log('sign in ok')
    return c.json({ address: result.address, token: result.token, expiresAt: result.expiresAt })
  })

  app.post('/wallets/check', async (c) => {
    const signedIn = session(c)
    if (!signedIn) return c.json({ error: 'not signed in' }, 401)
    const check = checkWallets((await json(c))?.wallets)
    if (!check.ok) return c.json({ error: check.error }, check.status)
    return c.json({ wallets: check.wallets })
  })

  // Ask for the recap of a wallet set. Answers at once with the job; the phone then polls it.
  app.post('/recap', async (c) => {
    const signedIn = session(c)
    if (!signedIn) return c.json({ error: 'not signed in' }, 401)
    if (!jobs) return c.json({ error: 'the server has no Coingecko key' }, 503)
    const body = await json(c)
    const check = checkWallets(body?.wallets)
    if (!check.ok) return c.json({ error: check.error }, check.status)
    const timeZone = isTimeZone(body?.timeZone) ? body.timeZone : 'UTC'
    return c.json(publicJob(jobs.start(signedIn, check.wallets, timeZone)))
  })

  app.get('/recap/:id', (c) => {
    const signedIn = session(c)
    if (!signedIn) return c.json({ error: 'not signed in' }, 401)
    const job = jobs?.get(c.req.param('id'))
    if (!job || job.owner !== signedIn) return c.json({ error: 'not found' }, 404)
    return c.json(publicJob(job))
  })

  // The $SOL line of the year for the intro. The same for everyone.
  app.get('/market/sol', async (c) => {
    if (!session(c)) return c.json({ error: 'not signed in' }, 401)
    if (!market) return c.json({ error: 'the server has no Coingecko key' }, 503)
    try {
      const line = await market.solYear(RECAP_YEAR)
      return line ? c.json(line) : c.json({ error: 'no data' }, 502)
    } catch {
      return c.json({ error: 'Coingecko did not answer' }, 502)
    }
  })

  return app
}

// Start the server only when this file is run directly, not when a test imports it.
if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT ?? 8787)
  const domain = process.env.SIGN_IN_DOMAIN ?? 'purrfolioapp.com'
  let secret = process.env.SESSION_SECRET
  if (!secret) {
    secret = randomBytes(32).toString('hex')
    console.warn('SESSION_SECRET is not set: using a random one, sessions end when the server restarts.')
  }
  const apiKey = process.env.COINGECKO_API_KEY
  if (!apiKey) console.warn('COINGECKO_API_KEY is not set: recaps are off.')
  const coingecko = apiKey ? new Coingecko({ apiKey }) : undefined
  const store = new MemoryStore()
  const jobs = coingecko ? new RecapJobs({ coingecko, tokens: new Tokens({ coingecko, store }) }) : undefined
  const market = coingecko ? new Market({ coingecko }) : undefined
  const app = createApp({ auth: new Auth({ domain, secret }), jobs, market })
  serve({ fetch: app.fetch, port }, () => console.log(`backend listening on http://localhost:${port}`))
}
