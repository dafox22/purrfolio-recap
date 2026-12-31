import assert from 'node:assert/strict'
import { test } from 'node:test'
import { base58Decode } from '../src/base58.ts'
import { Coingecko } from '../src/coingecko.ts'
import { MemoryJobStore } from '../src/job-store.ts'
import type { Market } from '../src/market.ts'
import { isOnCurve, resolveName, skrAccount, snsAccounts, splitName } from '../src/names.ts'
import { NO_SEEKER_SHARE, DAY_MAX_CALLS, RecapJobs, type Job } from '../src/recap-jobs.ts'
import { base58Encode } from '../src/solana.ts'
import { MemoryStore } from '../src/store.ts'
import { Tokens } from '../src/tokens.ts'
import { webStops } from '../src/web-stops.ts'
import { createWebRoutes, LOGO_MAX_BYTES, LOGOS_AT_ONCE, LOGOS_MAX, logoUrl, NAMES_MAX, POLLS_MAX, STARTS_MAX, visitorOf, type WebOptions } from '../src/web-routes.ts'

const NOW = Date.UTC(2026, 11, 25, 12)
const WALLET = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const OTHERS = ['So11111111111111111111111111111111111111112', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', 'mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So']

const SNS_PROGRAM = 'namesLPneVptA9Z5rqUDD9tMTWEJwofgaYwp8cawRkX'
const SNS_ROOT = '58PwtjSDuFHuUkYjH9BYnnQKHfwo9reZhC2zMJv9JPkx'
const SKR_PROGRAM = 'ALTNSZ46uaAUU7XUV6awvdorLGqAsPwa9shm7h4uP2FK'
const SKR_PARENT = 'F3A8kuikEiu6k2399oSJ1PWfcJYDHqpwoQ2e8psSDNuF'

type Account = { owner: string; data: Uint8Array } | null
const node = (accounts: Record<string, Account>) => {
  const state = { asked: 0 }
  return { state, rpc: { accountsBase64: async (list: string[]) => (state.asked++, list.map((address) => accounts[address] ?? null)) } }
}
const snsName = (owner: string, parent = SNS_ROOT): Account => ({ owner: SNS_PROGRAM, data: Buffer.concat([base58Decode(parent), base58Decode(owner), Buffer.alloc(32)]) })
function skrName(owner: string, options: { expires?: bigint; parent?: string } = {}): Account {
  const data = Buffer.alloc(200)
  Buffer.from(base58Decode(options.parent ?? SKR_PARENT)).copy(data, 8)
  Buffer.from(base58Decode(owner)).copy(data, 40)
  data.writeBigUInt64LE(options.expires ?? 0n, 104)
  return { owner: SKR_PROGRAM, data }
}

function realJobs() {
  const coingecko = new Coingecko({ apiKey: 'k', fetchFn: (async () => Response.json({ data: [] })) as unknown as typeof fetch, now: () => NOW } as ConstructorParameters<typeof Coingecko>[0])
  const store = new MemoryJobStore(() => NOW)
  const cache = new MemoryStore()
  return { store, jobs: new RecapJobs({ coingecko, tokens: new Tokens({ coingecko, store: cache }), cache, store: webStops(store, () => NOW), markSecret: 's', now: () => NOW, log: () => {} } as unknown as ConstructorParameters<typeof RecapJobs>[0]) }
}

function web(options: Partial<WebOptions> & { ip?: () => string } = {}) {
  const { ip, ...rest } = options
  return createWebRoutes({ open: true, secret: 's', rpc: node({}).rpc, clientIp: () => (ip ? ip() : '1.2.3.4'), now: () => NOW, ...rest })
}
const post = (body: unknown, type = 'application/json') => ({ method: 'POST', headers: { 'content-type': type }, body: JSON.stringify(body) })

test('a visitor is a keyed hash of the day and the address, never the address', () => {
  const one = visitorOf('1.2.3.4', 's', NOW)
  assert.match(one, /^web:[0-9a-f]{32}$/)
  assert.equal(visitorOf('::ffff:1.2.3.4', 's', NOW + 60_000), one)
  assert.notEqual(visitorOf('1.2.3.5', 's', NOW), one)
  assert.notEqual(visitorOf('1.2.3.4', 's', NOW + 86_400_000), one, 'another one the next day')
  assert.notEqual(visitorOf('1.2.3.4', 'other', NOW), one)
  assert.equal(visitorOf('2001:db8:1:2::1', 's', NOW), visitorOf('2001:0db8:1:2:aaaa:bbbb:cccc:dddd', 's', NOW), 'one /64 is one visitor')
  assert.notEqual(visitorOf('2001:db8:1:2::1', 's', NOW), visitorOf('2001:db8:1:3::1', 's', NOW))
})

test('a pasted wallet gets a job without a sign in, five new ones a day for one visitor', async () => {
  const { jobs } = realJobs()
  let ip = '1.2.3.4'
  const app = web({ jobs, ip: () => ip })
  const first = await app.request('/recap', post({ wallet: WALLET, timeZone: 'Europe/Prague' }))
  assert.equal(first.status, 200)
  assert.equal(first.headers.get('cache-control'), 'no-store')
  const { jobId, wallets } = await first.json()
  assert.equal(wallets, 1)
  for (const wallet of OTHERS.slice(0, 4)) assert.equal((await app.request('/recap', post({ wallet }))).status, 200)
  const sixth = await app.request('/recap', post({ wallet: OTHERS[4] }))
  assert.equal(sixth.status, 429)
  assert.equal((await sixth.json()).reason, 'daily')
  assert.equal((await (await app.request('/recap', post({ wallet: WALLET, timeZone: 'Europe/Prague' }))).json()).jobId, jobId, 'the stored one is given again')
  ip = '5.6.7.8'
  assert.equal((await app.request('/recap', post({ wallet: OTHERS[4] }))).status, 200)
  await jobs.idle()
  assert.equal((await (await app.request(`/recap/${jobId}`)).json()).jobId, jobId)
})

test('the same new wallet asked for many times at once is one recap and one place of the day', async () => {
  const { jobs } = realJobs()
  const app = web({ jobs })
  const answers = await Promise.all(Array.from({ length: 7 }, async () => (await app.request('/recap', post({ wallet: WALLET }))).json()))
  assert.equal(new Set(answers.map((answer) => answer.jobId)).size, 1)
  for (const wallet of OTHERS.slice(0, 4)) assert.equal((await app.request('/recap', post({ wallet }))).status, 200)
  await jobs.idle()
})

test('a flood of starts asks the store for little: the same one once, many different ones only a few', async () => {
  let started = 0
  let claims = 0
  const slow = () => new Promise((resolve) => setTimeout(resolve, 20))
  const jobs = { start: async (owner: string, wallets: string[]) => (started++, await slow(), { id: 'a', owner, wallets, status: 'queued', createdAt: NOW }), ahead: async () => 0 } as unknown as RecapJobs
  const store = new MemoryStore()
  const claim = store.claim.bind(store)
  store.claim = async (...args: Parameters<typeof claim>) => (claims++, claim(...args))
  const app = web({ jobs, store })
  const same = await Promise.all(Array.from({ length: STARTS_MAX }, () => app.request('/recap', post({ wallet: WALLET }))))
  assert.ok(same.every((answer) => answer.status === 200))
  assert.deepEqual([started, claims], [1, 1])
  assert.equal((await app.request('/recap', post({ wallet: WALLET }))).status, 429, 'too many in ten minutes')
  const other = web({ jobs, store })
  const different = await Promise.all(OTHERS.map((wallet) => other.request('/recap', post({ wallet }))))
  assert.deepEqual(different.map((answer) => answer.status), [200, 200, 200, 429, 429])
  assert.equal(started, 4)
})

test('a start another server is busy with is waited for a little, then refused and never done twice', async () => {
  const store = new MemoryStore()
  store.claim = async () => false
  const jobs = { start: () => assert.fail('no second start') } as unknown as RecapJobs
  const answer = await web({ jobs, store }).request('/recap', post({ wallet: WALLET }))
  assert.equal(answer.status, 429)
  assert.equal((await answer.json()).reason, 'busy')
})

test('one network of IPv6 addresses is not without end', async () => {
  const jobs = { start: async (owner: string, wallets: string[]) => ({ id: 'a', owner, wallets, status: 'queued', createdAt: NOW }), ahead: async () => 0 } as unknown as RecapJobs
  let n = 0
  const app = web({ jobs, ip: () => `2001:db8:1:${(n++).toString(16)}::1` })
  const codes = []
  for (let i = 0; i < 110; i++) codes.push((await app.request('/recap', post({ wallet: WALLET }))).status)
  assert.equal(codes.filter((code) => code === 200).length, 100)
})

test('a page that asks for its recap in a loop is stopped', async () => {
  const jobs = { get: async () => null } as unknown as RecapJobs
  const app = web({ jobs })
  for (let i = 0; i < POLLS_MAX; i++) assert.equal((await app.request('/recap/a')).status, 404)
  assert.equal((await app.request('/recap/a')).status, 429)
})

test('the web says the day a wallet was read, never the moment', async () => {
  const jobs = { get: async () => ({ id: 'a', owner: 'web:x', wallets: [WALLET], status: 'not_enough_data', createdAt: NOW, summary: { readAt: Date.parse('2026-12-20T09:13:44.123Z') } }) } as unknown as RecapJobs
  assert.equal((await (await web({ jobs }).request('/recap/a')).json()).readAt, Date.parse('2026-12-20T12:00:00Z'))
})

test('a $SOL line that fails is not asked for again at once', async () => {
  let asked = 0
  let at = NOW
  const jobs = { get: async () => ({ id: 'a', owner: 'web:x', wallets: [WALLET], status: 'ready', story: { version: 1 }, createdAt: NOW }) } as unknown as RecapJobs
  const market = { solYear: async () => (asked++, Promise.reject(new Error('401'))) } as unknown as Market
  const app = web({ jobs, market, now: () => at })
  for (let i = 0; i < 20; i++) assert.equal((await app.request('/recap/a')).status, 200)
  assert.equal(asked, 1)
  at += 61_000
  await app.request('/recap/a')
  assert.equal(asked, 2)
})

test('all visitors together have a number of names a day, and a bad name takes none', async () => {
  const fake = node({ [skrAccount('foxy')]: skrName(WALLET) })
  let left = 1
  const app = web({ rpc: fake.rpc, mayAskName: async () => left-- > 0 })
  assert.equal((await app.request('/resolve', post({ name: 'foxy' }))).status, 400)
  assert.equal((await app.request('/resolve', post({ name: 'foxy.skr' }))).status, 200)
  assert.equal((await app.request('/resolve', post({ name: 'foxy.skr' }))).status, 429)
  assert.equal(fake.state.asked, 1)
})

test('new web recaps stop at the share of the day that is left for wallets without a Seeker', async () => {
  const { jobs, store } = realJobs()
  await store.addUsage({ recaps: 0, botHits: 0, ms: 0, calls: Math.floor(DAY_MAX_CALLS * NO_SEEKER_SHARE) })
  const answer = await web({ jobs }).request('/recap', post({ wallet: WALLET }))
  assert.equal(answer.status, 429)
  assert.equal((await answer.json()).reason, 'busy')
})

test('a bad address, a bad body and a form from another page start nothing', async () => {
  const jobs = { start: () => assert.fail('no job') } as unknown as RecapJobs
  const app = web({ jobs })
  for (const wallet of ['', 'nope', `${WALLET}x`, 5, null, [WALLET]]) assert.equal((await app.request('/recap', post({ wallet }))).status, 400)
  assert.equal((await app.request('/recap', post({ wallet: WALLET }, 'text/plain'))).status, 400)
  assert.equal((await app.request('/recap', post({ wallet: WALLET, more: 'x'.repeat(2_000) }))).status, 413)
})

test('closed: no recap and no name, and the page is told', async () => {
  const jobs = { start: () => assert.fail('no job') } as unknown as RecapJobs
  const app = web({ jobs, open: false })
  assert.deepEqual(await (await app.request('/status')).json(), { open: false })
  assert.equal((await app.request('/recap', post({ wallet: WALLET }))).status, 503)
  assert.equal((await app.request('/resolve', post({ name: 'foxy.skr' }))).status, 503)
  assert.deepEqual(await (await web({ jobs }).request('/status')).json(), { open: true })
  assert.deepEqual(await (await web().request('/status')).json(), { open: false }, 'without a Coingecko key too')
})

test('a job of the app is never shown on the web, a web job is, with the $SOL line', async () => {
  const job = (owner: string) => ({ id: 'a', owner, key: '', wallets: [WALLET], timeZone: 'UTC', status: 'ready', story: { version: 1 }, createdAt: NOW }) as unknown as Job
  let owner = WALLET
  const jobs = { get: async () => job(owner) } as unknown as RecapJobs
  const market = { solYear: async () => ({ year: 2026, points: [1], highMonth: 0, lowMonth: 0 }) } as unknown as Market
  const app = web({ jobs, market })
  assert.equal((await app.request('/recap/a')).status, 404)
  owner = visitorOf('1.2.3.4', 's', NOW)
  const shown = await (await app.request('/recap/a')).json()
  assert.deepEqual(shown.sol.points, [1])
  assert.deepEqual(shown.story, { version: 1 })
  assert.equal(JSON.stringify(shown).includes('web:'), false)
})

test('the curve check knows wallets from program addresses', () => {
  assert.equal(isOnCurve(base58Decode(WALLET)), true)
  assert.equal(isOnCurve(base58Decode(snsAccounts('bonfida')[0])), false)
  assert.equal(isOnCurve(base58Decode(skrAccount('foxy'))), false)
  // The name account of bonfida, as @bonfida/spl-name-service derives it.
  assert.equal(snsAccounts('bonfida')[0], 'Crf8hzfthWGbGbLTVCiqRqV5MVnbpHB1L9KQMd6gsinb')
})

test('names: one label with .sns, .skr or .sol, nothing else', () => {
  assert.deepEqual(splitName('  Foxy.SKR '), { label: 'foxy', ending: 'skr' })
  assert.deepEqual(splitName('žluťoučký.sns'), { label: 'žluťoučký', ending: 'sns' })
  assert.deepEqual(splitName('caf\u00e9.sns'), { label: 'caf\u00e9', ending: 'sns' })
  assert.deepEqual(splitName('\u2764\ufe0f.sns'), { label: '\u2764\ufe0f', ending: 'sns' })
  for (const bad of ['foxy', '.skr', 'a.b.skr', 'foxy.eth', 'a b.skr', 'a\u200bb.skr', 'a/b.sns', `${'a'.repeat(64)}.sns`, '<b>.sns', 'foxy\ufe0f.skr', 'foxy\u3164.skr', 'foxy\u034f.skr', 'f\u043exy.skr', '\uff46oxy.skr', 'f\u0585xy.skr', '\u0261oxy.skr', 'fox\u0131.skr', 'cafe\u0301.sns']) assert.equal(splitName(bad), null, bad)
})

test('.skr: the owner, not an expired name, not a name under another parent', async () => {
  const at = skrAccount('foxy')
  const read = (account: Account) => resolveName(node({ [at]: account }).rpc, 'foxy.skr', NOW)
  assert.deepEqual(await read(skrName(WALLET)), { ok: true, address: WALLET, name: 'foxy.skr' })
  assert.deepEqual(await read(skrName(WALLET, { expires: BigInt(NOW / 1000 + 60) })), { ok: true, address: WALLET, name: 'foxy.skr' })
  assert.deepEqual(await read(skrName(WALLET, { expires: BigInt(NOW / 1000 - 60) })), { ok: false, reason: 'unknown' })
  assert.deepEqual(await read(skrName(WALLET, { parent: SNS_ROOT })), { ok: false, reason: 'unknown' })
  assert.deepEqual(await read(skrName(at)), { ok: false, reason: 'unsure' }, 'a program holds it')
  assert.deepEqual(await read(null), { ok: false, reason: 'unknown' })
})

test('.sns: the owner, and "unsure" when an NFT or a record says otherwise; .sol is never guessed', async () => {
  const [name, nft, record1, record2] = snsAccounts('foxy')
  const read = (more: Record<string, Account> = {}, input = 'foxy.sns') => resolveName(node({ [name]: snsName(WALLET), ...more }).rpc, input, NOW)
  assert.deepEqual(await read(), { ok: true, address: WALLET, name: 'foxy.sns' })
  assert.deepEqual(await read({ [nft]: { owner: 'x', data: Buffer.from([2]) } }), { ok: false, reason: 'unsure' })
  assert.equal((await read({ [nft]: { owner: 'x', data: Buffer.from([3]) } })).ok, true, 'an NFT that was given back')
  const record = (to: string): Account => ({ owner: SNS_PROGRAM, data: Buffer.concat([Buffer.alloc(96), base58Decode(to)]) })
  assert.deepEqual(await read({ [record1]: record(OTHERS[1]) }), { ok: false, reason: 'unsure' })
  assert.deepEqual(await read({ [record2]: record(OTHERS[1]) }), { ok: false, reason: 'unsure' })
  assert.equal((await read({ [record2]: record(WALLET) })).ok, true)
  assert.deepEqual(await read({}, 'foxy.sol'), { ok: false, reason: 'sol', suggest: 'foxy.sns' })
  assert.deepEqual(await read({ [name]: null }, 'foxy.sol'), { ok: false, reason: 'unknown' })
})

test('POST /resolve: bad names ask the node nothing, a node that is down is 503, a loop is stopped', async () => {
  const fake = node({ [skrAccount('foxy')]: skrName(WALLET) })
  const app = web({ rpc: fake.rpc })
  assert.equal((await app.request('/resolve', post({ name: 'foxy' }))).status, 400)
  assert.equal(fake.state.asked, 0)
  assert.deepEqual(await (await app.request('/resolve', post({ name: 'foxy.skr' }))).json(), { address: WALLET, name: 'foxy.skr' })
  assert.equal((await app.request('/resolve', post({ name: 'nobody.skr' }))).status, 404)
  const down = web({ rpc: { accountsBase64: async () => Promise.reject(new Error('https://node/?api-key=secret')) } })
  const answer = await down.request('/resolve', post({ name: 'foxy.skr' }))
  assert.equal(answer.status, 503)
  assert.equal((await answer.text()).includes('secret'), false)
  for (let i = 3; i < NAMES_MAX; i++) await app.request('/resolve', post({ name: 'foxy.skr' }))
  assert.equal((await app.request('/resolve', post({ name: 'foxy.skr' }))).status, 429)
})

test('logos: only pictures from the two hosts of token logos, not too big', async () => {
  const good = 'https://coin-images.coingecko.com/coins/images/1/large/a.png?1'
  for (const bad of [undefined, '', 'nope', 'http://coin-images.coingecko.com/a.png', 'https://evil.com/a.png', 'https://coin-images.coingecko.com.evil.com/a.png', 'https://coin-images.coingecko.com:8443/a.png', 'https://u:p@coin-images.coingecko.com/a.png', 'https://169.254.169.254/']) assert.equal(logoUrl(bad), null, String(bad))
  const ask = (response: () => Response) => {
    const fetchFn = (async (_url: URL, init: RequestInit) => {
      assert.equal(init.redirect, 'error')
      return response()
    }) as unknown as typeof fetch
    return web({ fetchFn }).request(`/logo?u=${encodeURIComponent(good)}`)
  }
  const image = await ask(() => new Response(Buffer.from('png'), { headers: { 'content-type': 'image/png', 'set-cookie': 'a=b' } }))
  assert.equal(image.status, 200)
  assert.equal(await image.text(), 'png')
  assert.equal(image.headers.get('set-cookie'), null)
  assert.equal(image.headers.get('x-content-type-options'), 'nosniff')
  assert.equal((await ask(() => new Response('<svg/>', { headers: { 'content-type': 'image/svg+xml' } }))).status, 404)
  assert.equal((await ask(() => new Response('no', { status: 500 }))).status, 404)
  assert.equal((await ask(() => new Response(Buffer.alloc(LOGO_MAX_BYTES + 1), { headers: { 'content-type': 'image/png' } }))).status, 404)
  assert.equal((await web().request('/logo?u=https://evil.com/a.png')).status, 400)
})

test('logos: a visitor gets only so many, only a few load at once, what follows the ? is dropped', async () => {
  const seen: string[] = []
  let open = () => {}
  const gate = new Promise<void>((resolve) => { open = resolve })
  let held = true
  const fetchFn = (async (url: URL) => {
    seen.push(String(url))
    if (held) await gate
    return new Response(Buffer.from('png'), { headers: { 'content-type': 'image/png' } })
  }) as unknown as typeof fetch
  const app = web({ fetchFn })
  const ask = (n: number) => app.request(`/logo?u=${encodeURIComponent(`https://coin-images.coingecko.com/a.png?${n}`)}`)
  const first = Array.from({ length: LOGOS_AT_ONCE }, (_, n) => ask(n))
  await new Promise((resolve) => setTimeout(resolve, 20))
  const over = await ask(99)
  assert.equal(over.status, 429)
  assert.equal(over.headers.get('cache-control'), 'no-store')
  held = false
  open()
  for (const answer of await Promise.all(first)) assert.equal(answer.status, 200)
  assert.deepEqual([...new Set(seen)], ['https://coin-images.coingecko.com/a.png'])
  for (let n = LOGOS_AT_ONCE; n < LOGOS_MAX; n++) assert.equal((await ask(n)).status, 200)
  assert.equal((await ask(0)).status, 429)
})
