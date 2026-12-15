// The routes of the Purrfolio Recap backend: wallet sign in, the recap job and shared market data.
// The server itself is put together in server.ts.

import { timingSafeEqual } from 'node:crypto'
import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { Auth } from './auth.ts'
import { isSolanaAddress } from './base58.ts'
import type { Market } from './market.ts'
import { canonicalTimeZone, nextPollMs, OWNER_MAX_ADDED_WALLETS, OWNER_MAX_ADDED_WALLETS_NO_SEEKER, RECAP_YEAR, RecapRefused, type Job, type RecapJobs } from './recap-jobs.ts'
import { isPushToken } from './push.ts'
import type { Seals } from './seal.ts'

export const MAX_WALLETS = 10
// The largest request body any route takes. A sign in is about 1 KB, a recap of ten wallets 0.5 KB.
export const MAX_BODY_BYTES = 16 * 1024
// A chain of /cron/drain goes ends after this many goes (about 80 s each), whatever is left: the
// scheduler starts a new chain the next day, and every phone that asks starts a go too.
export const MAX_DRAIN_HOPS = 400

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
// `ahead`: for a job that is not finished, how many recaps are in line before it. A number
// only, nothing of the other jobs. Left out when it is not known.
// `nextPollMs`: for a job that is not finished, when the phone should ask again (apps from v4).
// A waiting job (apps from v4) carries `resetAt` (ms, 00:00 UTC when it starts), `position` (its
// place among the waiting ones, 1 first; left out when not known) and `nextPollMs`.
type Waiting = Awaited<ReturnType<RecapJobs['waiting']>>
// A job without enough data carries `readAt` (ms): the moment its wallets were read, which the
// gate screen shows as a day. A job from before 14 Dec has none stored: it was read when it was made.
export function publicJob(job: Job, ahead: number | null = null, waiting: Waiting | null = null) {
  const unfinished = job.status === 'queued' || job.status === 'running'
  return {
    jobId: job.id,
    status: job.status,
    wallets: job.wallets.length,
    ...(ahead === null ? {} : { ahead }),
    ...(unfinished ? { nextPollMs: nextPollMs(ahead) } : {}),
    ...(waiting ? { resetAt: waiting.resetAt, nextPollMs: waiting.nextPollMs, ...(waiting.position === null ? {} : { position: waiting.position }) } : {}),
    ...(job.status === 'bot' ? { botWallet: job.botWallet } : {}),
    ...(job.status === 'not_enough_data' ? { readAt: job.summary?.readAt ?? job.createdAt } : {}),
    ...(job.status === 'ready' ? { story: job.story } : {}),
  }
}

export interface AppOptions {
  auth: Auth
  jobs?: RecapJobs
  market?: Market
  // Sealing a goal onchain. Left out when the server has no fee payer: sealing is then off.
  seals?: Seals
  // The daily housekeeping (hosted only) and the secret its caller must send.
  daily?: () => Promise<unknown>
  cronSecret?: string
  // How /cron/drain asks for its next go. For tests.
  fetchFn?: typeof fetch
  // Whether a wallet holds a Seeker Genesis Token (src/seeker.ts), for a session that does not
  // say (a token from before 13 Dec, or the node failed at sign in). The answer is not kept.
  // Without it (tests) every wallet may add ten.
  seeker?: (address: string) => Promise<boolean>
}

export function createApp(options: AppOptions) {
  const { auth, jobs, market, seals, daily, cronSecret } = options
  const drainFetch = options.fetchFn ?? fetch
  const app = new Hono()
  // No request needs more than a few KB (Foxy, 13 Dec): a bigger body is refused before it is read.
  app.use('*', bodyLimit({ maxSize: MAX_BODY_BYTES, onError: (c) => c.json({ error: 'request too large' }, 413) }))
  const session = (c: Context) => auth.readSession(c.req.header('authorization')?.replace(/^Bearer /, ''))
  const json = async (c: Context) => (await c.req.json().catch(() => null)) as Record<string, unknown> | null
  // `push: true` on a job that is not done, when the server can say "Your Recap is ready" (apps
  // from build 9 then offer "Notify me"; older apps never read it).
  const pushFlag = (job: Job) => (jobs?.pushOn && (job.status === 'waiting' || job.status === 'queued' || job.status === 'running') ? { push: true } : {})
  // Whether the signed in wallet holds a Seeker Genesis Token: what its session says, and a
  // session that does not say is asked now. Null when the node failed: not known, never "no".
  const holdsSeeker = async (c: Context, signedIn: string): Promise<boolean | null> => {
    if (!options.seeker) return true
    const said = auth.readSessionInfo(c.req.header('authorization')?.replace(/^Bearer /, ''))?.seeker ?? null
    return said ?? (await options.seeker(signedIn).catch(() => null))
  }
  // What a signed in wallet may start: with a Seeker Genesis Token ten added wallets and the
  // full calls of the day, without one no added wallet and a share of the calls (recap-jobs.ts,
  // NO_SEEKER_SHARE). Not known counts as no token here, but a refusal for that reason alone is
  // not final: /recap then says "ask again" (Foxy, 15 Dec).
  const recapLimits = (seeker: boolean | null) => ({ addedWallets: seeker ? OWNER_MAX_ADDED_WALLETS : OWNER_MAX_ADDED_WALLETS_NO_SEEKER, seeker: seeker === true })

  app.get('/health', (c) => c.json({ ok: true }))

  // Body optional: { host } names the host the app shows the wallet (build 4 on). Builds 1 to 3
  // send none and keep getting purrfolioapp.com.
  app.post('/auth/challenge', async (c) => c.json(await auth.createChallenge((await json(c))?.host)))

  app.post('/auth/verify', async (c) => {
    const body = await json(c)
    const address = typeof body?.address === 'string' ? body.address : ''
    const signedMessage = typeof body?.signedMessage === 'string' ? Buffer.from(body.signedMessage, 'base64') : null
    const signature = typeof body?.signature === 'string' ? Buffer.from(body.signature, 'base64') : null
    if (!isSolanaAddress(address) || !signedMessage || !signature) {
      return c.json({ error: 'bad request' }, 400)
    }
    const result = await auth.verifySignIn({ address, signedMessage, signature })
    if (!result.ok) {
      console.log(`sign in rejected: ${result.reason}`)
      return c.json({ error: result.reason }, 401)
    }
    console.log('sign in ok')
    return c.json({ address: result.address, token: result.token, expiresAt: result.expiresAt, seeker: result.seeker })
  })

  // Does the signed in wallet hold a Seeker Genesis Token? For an app whose sign in could not say
  // (the node did not answer in time): it shows that it is checking and asks again while this is null.
  app.get('/seeker', async (c) => {
    const signedIn = session(c)
    if (!signedIn) return c.json({ error: 'not signed in' }, 401)
    return c.json({ seeker: await holdsSeeker(c, signedIn) })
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
    const timeZone = canonicalTimeZone(body?.timeZone) ?? 'UTC'
    const seeker = await holdsSeeker(c, signedIn)
    try {
      const job = await jobs.start(signedIn, check.wallets, timeZone, recapLimits(seeker))
      // The day's calls are used up: the recap waits for 00:00 UTC. Apps up to v3 know only the
      // refusal and show their "come back tomorrow" line for "busy"; apps from v4 read the job.
      if (job.status === 'waiting') return c.json({ error: 'no new recap right now', reason: 'busy', ...publicJob(job, null, await jobs.waiting(job)), ...pushFlag(job) }, 429)
      return c.json({ ...publicJob(job, await jobs.ahead(job)), ...pushFlag(job) })
    } catch (error) {
      if (!(error instanceof RecapRefused)) throw error
      // Too many wallets only because the node did not say whether there is a Seeker Genesis
      // Token: a Seeker owner is not turned away for that. The app keeps loading and asks again.
      if (error.reason === 'wallets' && seeker === null) return c.json({ error: 'the Seeker Genesis Token could not be checked yet', reason: 'seeker' }, 503)
      // A stop for Coingecko credits (recap-jobs.ts). The phone has a line for each reason.
      return c.json({ error: 'no new recap right now', reason: error.reason }, 429)
    }
  })

  // The recap of the example wallet for "See an example Recap" (build 13), without a sign in. It
  // is one public wallet and the same answer for everyone: nothing of a user is read, and the
  // request can choose nothing. The phone asks this again until it is ready. With the story comes
  // the $SOL line of the intro, which a phone without a session cannot ask for. A ready answer is
  // kept for five minutes by the host's cache, so many phones are one request here.
  app.get('/example', async (c) => {
    if (!jobs) return c.json({ error: 'the server has no Coingecko key' }, 503)
    try {
      const job = await jobs.example()
      if (job.status === 'waiting') return c.json({ error: 'no new recap right now', reason: 'busy', ...publicJob(job, null, await jobs.waiting(job)) }, 429)
      if (job.status !== 'ready') return c.json(publicJob(job, await jobs.ahead(job)))
      const sol = (await market?.solYear(RECAP_YEAR).catch(() => null)) ?? null
      c.header('cache-control', 'public, max-age=0, s-maxage=300')
      return c.json({ ...publicJob(job), ...(sol ? { sol } : {}) })
    } catch (error) {
      if (!(error instanceof RecapRefused)) throw error
      // Whatever the stop was, it is not this visitor's own: "busy" is the one that is true.
      return c.json({ error: 'no new recap right now', reason: 'busy' }, 429)
    }
  })

  app.get('/recap/:id', async (c) => {
    const signedIn = session(c)
    if (!signedIn) return c.json({ error: 'not signed in' }, 401)
    const job = await jobs?.get(c.req.param('id'))
    if (!jobs || !job || job.owner !== signedIn) return c.json({ error: 'not found' }, 404)
    if (job.status === 'waiting') return c.json({ ...publicJob(job, null, await jobs.waiting(job)), ...pushFlag(job) })
    return c.json({ ...publicJob(job, await jobs.ahead(job)), ...pushFlag(job) })
  })

  // "Tell me when it is ready" (build 9): the phone's push token for its own job that is not done
  // yet. Signed in only, only the owner's job, one token per job (a new one takes the old one's
  // place), kept at most 24 hours (push.ts). The token is never logged or answered back.
  app.post('/recap/:id/push', async (c) => {
    const signedIn = session(c)
    if (!signedIn) return c.json({ error: 'not signed in' }, 401)
    const job = await jobs?.get(c.req.param('id'))
    if (!jobs || !job || job.owner !== signedIn) return c.json({ error: 'not found' }, 404)
    if (!jobs.pushOn) return c.json({ error: 'push is off' }, 404)
    const token = (await json(c))?.token
    if (!isPushToken(token)) return c.json({ error: 'invalid token' }, 400)
    return c.json({ push: await jobs.registerPush(job, token) })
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

  // Sealing the goal onchain (src/seal.ts). All three need a session: the signed in wallet is
  // the only wallet whose goal a request can seal, and the only one it can ask about.
  // Is sealing on, and the promise this wallet sealed before, if any.
  app.get('/seal', async (c) => {
    const signedIn = session(c)
    if (!signedIn) return c.json({ error: 'not signed in' }, 401)
    if (!seals) return c.json({ enabled: false, promise: null })
    try {
      const promise = await seals.read(signedIn)
      return c.json({ enabled: true, promise: promise ? { goal: promise.goal, signature: promise.signature, createdAt: promise.createdAt } : null })
    } catch {
      // Sealing still works when the stored promise cannot be read.
      return c.json({ enabled: true, promise: null })
    }
  })

  // The transaction for the wallet to sign and send. Our fee payer has signed it already.
  app.post('/seal/prepare', async (c) => {
    const signedIn = session(c)
    if (!signedIn) return c.json({ error: 'not signed in' }, 401)
    if (!seals) return c.json({ error: 'sealing is off' }, 503)
    const body = await json(c)
    try {
      const result = await seals.prepare(signedIn, body?.goal, body?.recap)
      if (result.ok) return c.json({ transaction: result.transaction, ticket: result.ticket })
      if (result.reason === 'bad_goal') return c.json({ error: 'this goal cannot be sealed' }, 400)
      if (result.reason === 'no_recap') return c.json({ error: 'no finished recap of this wallet' }, 403)
      if (result.reason === 'sealed') return c.json({ error: 'this wallet has sealed its goal' }, 409)
      if (result.reason === 'limit') return c.json({ error: 'no tries left for this wallet' }, 429)
      // The transaction handed out a moment ago can still land. The app says "try again".
      if (result.reason === 'busy') return c.json({ error: 'the last transaction of this wallet can still land, try again in a minute', reason: 'busy' }, 423)
      // `reason` tells the app that our fee payer is empty, so it can say so to the user.
      if (result.reason === 'empty') return c.json({ error: 'sealing is paused', reason: 'empty' }, 503)
      return c.json({ error: 'sealing is off' }, 503)
    } catch {
      return c.json({ error: 'sealing did not work' }, 502)
    }
  })

  // Did the transaction of this ticket land? The server looks on Solana itself.
  app.post('/seal/confirm', async (c) => {
    const signedIn = session(c)
    if (!signedIn) return c.json({ error: 'not signed in' }, 401)
    if (!seals) return c.json({ error: 'sealing is off' }, 503)
    const body = await json(c)
    try {
      const result = await seals.confirm(signedIn, body?.ticket)
      if (result.status === 'bad_ticket') return c.json({ error: 'unknown ticket' }, 400)
      return c.json(result)
    } catch {
      return c.json({ error: 'Solana did not answer' }, 502)
    }
  })

  const fromScheduler = (header: string | undefined) => {
    const given = Buffer.from(header ?? '')
    const wanted = Buffer.from(`Bearer ${cronSecret ?? ''}`)
    return Boolean(cronSecret) && given.length === wanted.length && timingSafeEqual(given, wanted)
  }

  // Called once a day by the host's scheduler: clears old rows and checks the month's usage.
  app.get('/cron/daily', async (c) => {
    if (!daily || !fromScheduler(c.req.header('authorization'))) return c.json({ error: 'not found' }, 404)
    return c.json({ ok: true, ...((await daily()) as object) })
  })

  // Starts the recaps that waited for today (RecapJobs.drain). The host's scheduler calls it once
  // a day after 00:00 UTC (vercel.json; on the Hobby plan it comes within that hour), so a recap
  // starts also when nobody has the app open. One go works for about 80 s, then asks for the next
  // go here before it ends, until no waiting recap is left. A phone that asks for its waiting
  // recap after 00:00 starts a go too, so an open app does not wait for the scheduler.
  app.get('/cron/drain', async (c) => {
    if (!jobs || !fromScheduler(c.req.header('authorization'))) return c.json({ error: 'not found' }, 404)
    const hop = Number(c.req.header('x-drain-hop') ?? 0) || 0
    const next = new URL('/cron/drain', c.req.url).toString()
    const more = hop >= MAX_DRAIN_HOPS ? undefined : () => drainFetch(next, { headers: { authorization: `Bearer ${cronSecret}`, 'x-drain-hop': String(hop + 1) }, signal: AbortSignal.timeout(10_000) })
    jobs.drainInBackground(more)
    return c.json({ ok: true, hop }, 202)
  })

  return app
}
