// The routes of the web Recap (recap.purrfolioapp.com), mounted at /web by server.ts: the recap of
// one pasted wallet without a sign in, names to addresses, and token logos. The Seeker app uses
// none of these. The recap itself, its queue and its stops are the same as for the app.
//
// A visitor has no wallet of their own here, so the stops of one owner (5 new recaps and 1,000
// calls a day, recap-jobs.ts) hold for the network address they come from. The address itself is
// never stored or logged: the owner of a web job is "web:" and a keyed hash of the UTC day and the
// address, which is another one every day. The stops of all visitors together are in web-stops.ts.

import { createHmac } from 'node:crypto'
import { isIPv6 } from 'node:net'
import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { isSolanaAddress } from './base58.ts'
import type { Market } from './market.ts'
import { resolveName, splitName } from './names.ts'
import { canonicalTimeZone, RECAP_YEAR, RecapRefused, type Job, type RecapJobs } from './recap-jobs.ts'
import { publicJob } from './routes.ts'
import type { SolanaRpc } from './solana.ts'
import { MemoryStore, type Store } from './store.ts'
import { WEB_OWNER } from './web-stops.ts'

export { WEB_OWNER }
const MAX_WEB_BODY_BYTES = 1024
// The pasted wallet always counts as an added one. The stop here is the recaps of a day, not these.
const WEB_ADDED_WALLETS = 1_000
// Names are asked from our Solana node, logos from two hosts: at most this many per visitor in ten
// minutes.
export const NAMES_MAX = 30
// Recaps asked for and questions for a recap (the page asks every 2 s) per visitor in the same time.
// With IPv6 one line can hold many visitors, so the network above them (/48) has a number too.
export const STARTS_MAX = 30
export const NETWORK_STARTS_MAX = 100
export const POLLS_MAX = 1_500
// Recaps of one visitor that may be starting at the same moment.
const STARTING_MAX = 3
// A story shows a few dozen logos at most.
export const LOGOS_MAX = 300
export const LOGOS_AT_ONCE = 20
const WINDOW_MS = 10 * 60_000
const MAX_VISITORS_COUNTED = 20_000
// The same visitor asking for the same wallet twice at the same moment: the second one waits for
// the first, and then gets its job.
const START_LOCK_MS = 15_000
const START_WAIT_MS = 5_000
const START_ASK_MS = 250
// A $SOL line that could not be read is not asked for again for this long: each try is a call.
const SOL_AGAIN_MS = 60_000

// Where Coingecko's answers point for token logos. Nothing else is ever fetched for a visitor.
const LOGO_HOSTS = new Set(['coin-images.coingecko.com', 'assets.geckoterminal.com'])
const LOGO_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
export const LOGO_MAX_BYTES = 2 * 1024 * 1024
const LOGO_TIMEOUT_MS = 8_000

export interface WebOptions {
  // Whether pasted wallets are read. Off: only the sample of GET /example works on the web.
  open: boolean
  // The key of the visitor hash: the server's own secret.
  secret: string
  jobs?: RecapJobs
  market?: Market
  rpc: Pick<SolanaRpc, 'accountsBase64'>
  // The shared cache, for the lock on starting a recap. In memory when it is not given.
  store?: Store
  // Takes one of the day's names of all visitors together. False when none is left.
  mayAskName?: () => Promise<boolean>
  // The network address a request comes from. Null when it is not known.
  clientIp: (c: Context) => string | null
  fetchFn?: typeof fetch
  now?: () => number
}

// One visitor. A home or a phone gets a whole /64 of IPv6 addresses, so that is one visitor too.
// `groups` 3 is the network above it, a /48.
export function visitorOf(ip: string | null, secret: string, now: number, groupCount: 3 | 4 = 4): string {
  let from = (ip ?? 'unknown').trim().toLowerCase().replace(/^::ffff:(?=\d+\.)/, '')
  if (isIPv6(from)) {
    const [head, tail] = from.split('%')[0].split('::')
    const left = head ? head.split(':') : []
    const right = tail ? tail.split(':') : []
    const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right]
    from = groups.slice(0, groupCount).map((group) => parseInt(group, 16).toString(16)).join(':')
  }
  const day = new Date(now).toISOString().slice(0, 10)
  return WEB_OWNER + createHmac('sha256', secret).update(`web visitor|${day}|${from}`).digest('hex').slice(0, 32)
}

export function logoUrl(input: string | undefined): URL | null {
  if (!input || input.length > 500) return null
  try {
    const url = new URL(input)
    // Without what follows the "?": the picture is the same, and one logo is one address in a cache.
    url.search = ''
    url.hash = ''
    return url.protocol === 'https:' && LOGO_HOSTS.has(url.host) && !url.username && !url.password ? url : null
  } catch {
    return null
  }
}

export function createWebRoutes(options: WebOptions) {
  const { open, secret, jobs, market, rpc, clientIp } = options
  const fetchFn = options.fetchFn ?? fetch
  const now = options.now ?? Date.now
  const store = options.store ?? new MemoryStore()
  const app = new Hono()
  app.use('*', bodyLimit({ maxSize: MAX_WEB_BODY_BYTES, onError: (c) => c.json({ error: 'request too large' }, 413) }))
  // Only real JSON requests: a form or a script on somebody else's page cannot send one here
  // without asking this server first, and it never says yes (no CORS headers).
  const json = async (c: Context) => {
    if (!/^application\/json\b/i.test(c.req.header('content-type') ?? '')) return null
    return (await c.req.json().catch(() => null)) as Record<string, unknown> | null
  }

  let solFailedAt = -Infinity
  const solLine = async () => {
    if (!market || now() - solFailedAt < SOL_AGAIN_MS) return null
    const sol = await market.solYear(RECAP_YEAR).catch(() => null)
    if (!sol) solFailedAt = now()
    return sol
  }

  // What the page may see of a web job. With the story comes the $SOL line of the intro.
  const answer = async (c: Context, job: Job) => {
    c.header('cache-control', 'no-store')
    if (job.status === 'waiting') return c.json(publicJob(job, null, await jobs!.waiting(job)))
    // Only the day a wallet was read, not the moment: somebody else may have asked for it, in the
    // app too. Noon is the same day for nearly every time zone.
    if (job.status === 'not_enough_data') {
      const shown = publicJob(job)
      return c.json({ ...shown, readAt: Date.parse(`${new Date(shown.readAt ?? job.createdAt).toISOString().slice(0, 10)}T12:00:00Z`) })
    }
    if (job.status !== 'ready') return c.json(publicJob(job, await jobs!.ahead(job)))
    const sol = await solLine()
    return c.json({ ...publicJob(job), ...(sol ? { sol } : {}) })
  }

  // Whether the page may offer the wallet field.
  app.get('/status', (c) => {
    c.header('cache-control', 'public, max-age=0, s-maxage=30')
    return c.json({ open: open && Boolean(jobs) })
  })

  // Whether a visitor passed `max` requests in ten minutes. Counted in this process only: it is
  // there against a loop, not to be exact. The oldest is forgotten when too many are counted.
  const counter = (max: number) => {
    const asked = new Map<string, { since: number; count: number }>()
    return (visitor: string) => {
      const at = now()
      const seen = asked.get(visitor)
      if (seen && at - seen.since <= WINDOW_MS) return ++seen.count > max
      asked.delete(visitor)
      if (asked.size >= MAX_VISITORS_COUNTED) for (const oldest of asked.keys()) { asked.delete(oldest); break }
      asked.set(visitor, { since: at, count: 1 })
      return false
    }
  }
  const tooManyStarts = counter(STARTS_MAX)
  const tooManyFromNetwork = counter(NETWORK_STARTS_MAX)
  const tooManyPolls = counter(POLLS_MAX)

  // The same start asked for many times at once is done once: in this process they share it, and
  // between processes a lock in the shared cache makes the others wait a little. A visitor who
  // starts many different ones at the same moment is told to come back.
  const starting = new Map<string, Promise<Job>>()
  const startingOf = new Map<string, number>()
  const startOnce = (visitor: string, what: string, work: () => Promise<Job>): Promise<Job> => {
    const same = starting.get(what)
    if (same) return same
    const mine = startingOf.get(visitor) ?? 0
    if (mine >= STARTING_MAX) return Promise.reject(new RecapRefused('busy'))
    startingOf.set(visitor, mine + 1)
    const run = locked(what, work).finally(() => {
      starting.delete(what)
      const left = (startingOf.get(visitor) ?? 1) - 1
      if (left > 0) startingOf.set(visitor, left)
      else startingOf.delete(visitor)
    })
    starting.set(what, run)
    return run
  }
  const locked = async (what: string, work: () => Promise<Job>): Promise<Job> => {
    const key = `web-start:${createHmac('sha256', secret).update(what).digest('hex')}`
    const until = Date.now() + START_WAIT_MS
    while (!(await store.claim(key, START_LOCK_MS))) {
      if (Date.now() >= until) throw new RecapRefused('busy')
      await new Promise((resolve) => setTimeout(resolve, START_ASK_MS))
    }
    try {
      return await work()
    } finally {
      await store.take(key).catch(() => null)
    }
  }

  app.post('/recap', async (c) => {
    if (!open || !jobs) return c.json({ error: 'the web recap is closed', reason: 'closed' }, 503)
    const body = await json(c)
    const wallet = typeof body?.wallet === 'string' ? body.wallet : ''
    if (!isSolanaAddress(wallet)) return c.json({ error: 'invalid address', reason: 'address' }, 400)
    const timeZone = canonicalTimeZone(body?.timeZone) ?? 'UTC'
    try {
      const ip = clientIp(c)
      const visitor = visitorOf(ip, secret, now())
      const crowded = ip !== null && isIPv6(ip) && tooManyFromNetwork(visitorOf(ip, secret, now(), 3))
      if (tooManyStarts(visitor) || crowded) throw new RecapRefused('busy')
      const job = await startOnce(visitor, `${visitor}|${wallet}|${timeZone}`, () => jobs.start(visitor, [wallet], timeZone, { addedWallets: WEB_ADDED_WALLETS, seeker: false }))
      return await answer(c, job)
    } catch (error) {
      if (!(error instanceof RecapRefused)) throw error
      return c.json({ error: 'no new recap right now', reason: error.reason }, 429)
    }
  })

  // The id is 96 random bits and only the page that asked has it. A job of the app is never shown.
  app.get('/recap/:id', async (c) => {
    if (tooManyPolls(visitorOf(clientIp(c), secret, now()))) {
      c.header('cache-control', 'no-store')
      return c.json({ error: 'too many requests', reason: 'busy' }, 429)
    }
    const job = await jobs?.get(c.req.param('id'))
    if (!job || !job.owner.startsWith(WEB_OWNER)) return c.json({ error: 'not found' }, 404)
    return answer(c, job)
  })

  const tooManyNames = counter(NAMES_MAX)
  const tooManyLogos = counter(LOGOS_MAX)

  // A name to its wallet (src/names.ts). A POST, so a name is in no address and no access log.
  app.post('/resolve', async (c) => {
    c.header('cache-control', 'no-store')
    if (!open) return c.json({ error: 'the web recap is closed', reason: 'closed' }, 503)
    const name = (await json(c))?.name
    if (typeof name !== 'string' || name.length > 100) return c.json({ error: 'invalid name', reason: 'invalid' }, 400)
    if (tooManyNames(visitorOf(clientIp(c), secret, now()))) return c.json({ error: 'too many names', reason: 'daily' }, 429)
    try {
      // A name that cannot be one costs nothing, so it takes nothing from the day.
      if (splitName(name) && options.mayAskName && !(await options.mayAskName())) return c.json({ error: 'too many names', reason: 'busy' }, 429)
      const found = await resolveName(rpc, name, now())
      if (found.ok) return c.json({ address: found.address, name: found.name })
      return c.json({ error: 'no wallet for this name', reason: found.reason, ...(found.suggest ? { suggest: found.suggest } : {}) }, found.reason === 'invalid' ? 400 : 404)
    } catch {
      return c.json({ error: 'Solana did not answer', reason: 'busy' }, 503)
    }
  })

  // A token logo through this server, so the visitor's browser talks to nobody else, and the share
  // card can be drawn (a browser does not let a page save a picture with a foreign image in it).
  let loading = 0
  app.get('/logo', async (c) => {
    const url = logoUrl(c.req.query('u'))
    if (!url) return c.json({ error: 'not a token logo' }, 400)
    const missing = () => {
      c.header('cache-control', 'public, max-age=300')
      return c.json({ error: 'no logo' }, 404)
    }
    if (loading >= LOGOS_AT_ONCE || tooManyLogos(visitorOf(clientIp(c), secret, now()))) {
      c.header('cache-control', 'no-store')
      return c.json({ error: 'too many logos' }, 429)
    }
    loading += 1
    try {
      const response = await fetchFn(url, { redirect: 'error', signal: AbortSignal.timeout(LOGO_TIMEOUT_MS), headers: { accept: 'image/webp,image/png,image/jpeg,image/gif' } })
      const type = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
      if (!response.ok || !LOGO_TYPES.has(type) || Number(response.headers.get('content-length') ?? 0) > LOGO_MAX_BYTES || !response.body) {
        await response.body?.cancel()
        return missing()
      }
      const parts: Uint8Array[] = []
      let size = 0
      for await (const part of response.body) {
        size += part.length
        if (size > LOGO_MAX_BYTES) return missing()
        parts.push(part)
      }
      return c.body(new Uint8Array(Buffer.concat(parts)), 200, {
        'content-type': type,
        'cache-control': 'public, max-age=86400, s-maxage=604800',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; sandbox",
      })
    } catch {
      return missing()
    } finally {
      loading -= 1
    }
  })

  return app
}
