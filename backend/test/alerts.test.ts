import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ALERT_LEVELS, Alerts, type AlertCounts } from '../src/alerts.ts'
import { MemoryJobStore, type Job } from '../src/job-store.ts'
import { MemoryStore } from '../src/store.ts'

const NOW = Date.UTC(2026, 11, 13, 12, 0, 0)
const MIN = 60 * 1000
const HOUR = 60 * MIN
const TOKEN = '123456:test-token'
const ZERO: AlertCounts = { dayCalls: 0, monthCalls: 0, ownersSpent: 0, newOwners: 0, created: 0, failed: 0 }

function setup(options: { token?: string; chatId?: string; counts?: () => Promise<AlertCounts>; telegram?: (n: number) => Response | Promise<Response> } = {}) {
  let clock = NOW
  const sent: { url: string; chatId: string; text: string }[] = []
  const lines: string[] = []
  let asked = 0
  let current = { ...ZERO }
  const cache = new MemoryStore(() => clock)
  const fetchFn = (async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body))
    const answer = options.telegram ? await options.telegram(sent.length) : Response.json({ ok: true })
    if (answer.ok) sent.push({ url, chatId: body.chat_id, text: body.text })
    return answer
  }) as unknown as typeof fetch
  const alerts = new Alerts({
    token: 'token' in options ? options.token : TOKEN,
    chatId: 'chatId' in options ? options.chatId : '42',
    cache,
    counts:
      options.counts ??
      (async () => {
        asked++
        return current
      }),
    dayMaxCalls: 125_000,
    monthMaxCalls: 470_000,
    fetchFn,
    now: () => clock,
    log: (line) => lines.push(line),
  })
  return {
    alerts,
    sent,
    lines,
    cache,
    asked: () => asked,
    set: (counts: Partial<AlertCounts>) => (current = { ...ZERO, ...counts }),
    later: (ms: number) => (clock += ms),
  }
}

test('without the token or the chat id nothing is sent and nothing is counted', async () => {
  for (const missing of [{ token: undefined }, { chatId: undefined }, { token: '' }]) {
    const t = setup(missing)
    t.set({ dayCalls: 125_000, failed: 50, created: 50 })
    assert.equal(t.alerts.on, false)
    await t.alerts.check()
    await t.alerts.queueStarted()
    for (let i = 0; i < 30; i++) t.alerts.rateLimited()
    assert.equal(t.sent.length, 0)
    assert.equal(t.asked(), 0)
  }
})

test('the day levels 50, 80 and 100 %: each once a day, only the highest passed, numbers only', async () => {
  const t = setup()
  t.set({ dayCalls: 40_000 })
  await t.alerts.check()
  assert.equal(t.sent.length, 0)
  t.later(5 * MIN)
  t.set({ dayCalls: 70_000 })
  await t.alerts.check()
  assert.equal(t.sent.length, 1)
  assert.equal(t.sent[0].text, "Purrfolio Recap: 56 % of today's Coingecko calls used (70,000 of 125,000).")
  assert.equal(t.sent[0].chatId, '42')
  assert.equal(t.sent[0].url, `https://api.telegram.org/bot${TOKEN}/sendMessage`)
  // Still past 50 % an hour later: not sent again.
  t.later(HOUR)
  await t.alerts.check()
  assert.equal(t.sent.length, 1)
  // 80 and 100 % passed together: only 100 % is sent, 80 % is not sent after it.
  t.later(HOUR)
  t.set({ dayCalls: 125_000 })
  await t.alerts.check()
  t.later(HOUR)
  await t.alerts.check()
  assert.deepEqual(t.sent.map((item) => item.text.match(/(\d+) %/)?.[1]), ['56', '100'])
  // The next UTC day starts again.
  t.later(24 * HOUR)
  t.set({ dayCalls: 63_000 })
  await t.alerts.check()
  assert.equal(t.sent.length, 3)
})

test('the month levels 70 and 90 %', async () => {
  const t = setup()
  t.set({ monthCalls: 330_000 })
  await t.alerts.check()
  assert.equal(t.sent.length, 1)
  assert.equal(t.sent[0].text, "Purrfolio Recap: 70 % of this month's Coingecko calls used (330,000 of 470,000).")
  t.later(HOUR)
  t.set({ monthCalls: 425_000 })
  await t.alerts.check()
  assert.match(t.sent[1].text, /^Purrfolio Recap: 90 % of this month's/)
})

test('accounts past their day, new accounts and failed recaps: at their levels, once an hour each', async () => {
  const t = setup()
  t.set({ ownersSpent: ALERT_LEVELS.ownersSpentPerHour - 1, newOwners: ALERT_LEVELS.newOwnersPerHour - 1, failed: 9, created: 20 })
  await t.alerts.check()
  assert.equal(t.sent.length, 0)
  t.later(5 * MIN)
  // 10 failed of 200 is 5 %: under the share.
  t.set({ ownersSpent: 3, newOwners: 100, failed: 10, created: 200 })
  await t.alerts.check()
  assert.deepEqual(t.sent.map((item) => item.text), [
    'Purrfolio Recap: 3 signed in wallets used up their 1,000 Coingecko calls of the day (active in the last hour).',
    'Purrfolio Recap: 100 new accounts asked for their first recap in the last hour.',
  ])
  t.later(5 * MIN)
  t.set({ ownersSpent: 4, newOwners: 150, failed: 12, created: 100 })
  await t.alerts.check()
  assert.equal(t.sent.length, 3)
  assert.equal(t.sent[2].text, 'Purrfolio Recap: 12 of 100 recaps asked for in the last hour failed.')
  // Within the hour none of them again.
  t.later(30 * MIN)
  await t.alerts.check()
  assert.equal(t.sent.length, 3)
  t.later(31 * MIN)
  await t.alerts.check()
  assert.equal(t.sent.length, 6)
})

test('the counts are asked for at most every 5 minutes', async () => {
  const t = setup()
  await t.alerts.check()
  await t.alerts.check()
  t.later(4 * MIN)
  await t.alerts.check()
  assert.equal(t.asked(), 1)
  t.later(MIN)
  await t.alerts.check()
  assert.equal(t.asked(), 2)
})

test('the waiting line: once a UTC day', async () => {
  const t = setup()
  await t.alerts.queueStarted()
  t.later(2 * HOUR)
  await t.alerts.queueStarted()
  assert.equal(t.sent.length, 1)
  assert.match(t.sent[0].text, /waiting line started/)
  t.later(24 * HOUR)
  await t.alerts.queueStarted()
  assert.equal(t.sent.length, 2)
})

test('429 answers: 20 in 5 minutes in this instance send one alert, and a storm asks the cache once', async () => {
  const t = setup()
  let reads = 0
  const getMany = t.cache.getMany.bind(t.cache)
  t.cache.getMany = (keys) => {
    reads++
    return getMany(keys)
  }
  for (let i = 0; i < ALERT_LEVELS.rateLimitedIn5Min - 1; i++) {
    t.alerts.rateLimited()
    t.later(10_000)
  }
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(t.sent.length, 0)
  // 19 spread over 190 s, all in the window: the 20th sends.
  t.alerts.rateLimited()
  for (let i = 0; i < 200; i++) t.alerts.rateLimited()
  await new Promise((resolve) => setTimeout(resolve, 10))
  assert.equal(t.sent.length, 1)
  assert.equal(t.sent[0].text, 'Purrfolio Recap: 20 answers 429 from Coingecko in 5 minutes (one server instance).')
  assert.equal(reads, 1)
  // Old ones fall out of the window.
  const u = setup()
  for (let i = 0; i < 40; i++) {
    u.alerts.rateLimited()
    u.later(20_000)
  }
  await new Promise((resolve) => setTimeout(resolve, 10))
  assert.equal(u.sent.length, 0)
})

test('Telegram failing or the counts failing never throw, never log the token, and the alert is tried again', async () => {
  let down = true
  const t = setup({ telegram: () => (down ? new Response('no', { status: 502 }) : Response.json({ ok: true })) })
  t.set({ dayCalls: 70_000 })
  await t.alerts.check()
  assert.equal(t.sent.length, 0)
  assert.deepEqual(t.lines, ['telegram alert not sent: 502'])
  down = false
  t.later(5 * MIN)
  await t.alerts.check()
  assert.equal(t.sent.length, 1)

  const thrown = setup({ telegram: () => Promise.reject(new Error(`fetch failed for https://api.telegram.org/bot${TOKEN}/sendMessage`)) })
  await thrown.alerts.queueStarted()
  assert.deepEqual(thrown.lines, ['telegram alert not sent'])

  const counts = setup({ counts: () => Promise.reject(new Error('db down')) })
  await counts.alerts.check()
  assert.deepEqual(counts.lines, ['alert counts were not read'])

  const cacheDown = setup()
  cacheDown.cache.getMany = () => Promise.reject(new Error('db down'))
  cacheDown.set({ dayCalls: 125_000, failed: 50, created: 50 })
  await cacheDown.alerts.check()
  await cacheDown.alerts.queueStarted()
  assert.equal(cacheDown.sent.length, 0)
  for (const line of [...t.lines, ...thrown.lines, ...counts.lines, ...cacheDown.lines]) assert.ok(!line.includes(TOKEN) && !line.includes('test-token'))
})

test('the memory store counts as the database does', async () => {
  let clock = NOW
  const store = new MemoryJobStore(() => clock)
  const job = (id: string, owner: string, createdAt: number, status: Job['status']): Job => ({ id, owner, key: id, wallets: [owner], timeZone: 'UTC', status, createdAt, touchedAt: 0, claims: 0, done: 0, calls: 0, rows: 0 })
  await store.create(job('a', 'old', NOW - 3 * HOUR, 'ready'))
  await store.create(job('b', 'old', NOW - 10 * MIN, 'failed'))
  await store.create(job('c', 'new1', NOW - 20 * MIN, 'ready'))
  await store.create(job('d', 'new2', NOW - 5 * MIN, 'failed'))
  await store.addUsage({ recaps: 1, botHits: 0, calls: 900, ms: 0 })
  await store.ownerCalls('old', 1_000)
  await store.ownerCalls('new1', 999)
  assert.deepEqual(await store.alertCounts(1_000), { dayCalls: 900, monthCalls: 900, ownersSpent: 1, newOwners: 2, created: 3, failed: 2 })
  clock += 2 * HOUR
  assert.deepEqual(await store.alertCounts(1_000), { dayCalls: 900, monthCalls: 900, ownersSpent: 0, newOwners: 0, created: 0, failed: 0 })
})

test('a recap goes on whatever the alerts do, and the waiting line is told to them', async () => {
  const { Coingecko } = await import('../src/coingecko.ts')
  const { RecapJobs, DAY_MAX_CALLS } = await import('../src/recap-jobs.ts')
  const { Tokens } = await import('../src/tokens.ts')
  const coingecko = new Coingecko({ apiKey: 'test', fetchFn: (async () => Response.json({ data: [] })) as unknown as typeof fetch, sleep: async () => {}, maxPerMinute: 1_000_000 })
  const store = new MemoryJobStore(() => NOW)
  const told: string[] = []
  const alerts = {
    check: () => {
      told.push('check')
      throw new Error('alerts broke')
    },
    queueStarted: async () => {
      told.push('queue')
      throw new Error('telegram down')
    },
  }
  const jobs = new RecapJobs({ coingecko, tokens: new Tokens({ coingecko, store: new MemoryStore() }), cache: new MemoryStore(), store, now: () => NOW, log: () => {}, alerts })
  const wallet = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
  const job = await jobs.start(wallet, [wallet], 'UTC')
  await jobs.idle()
  assert.equal((await jobs.get(job.id))!.status, 'not_enough_data')
  assert.deepEqual(told, ['check', 'check'])
  await store.addUsage({ recaps: 0, botHits: 0, calls: DAY_MAX_CALLS, ms: 0 })
  const waiting = await jobs.start(wallet, [wallet], 'Europe/Prague')
  assert.equal(waiting.status, 'waiting')
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(told, ['check', 'check', 'check', 'queue'])
})
