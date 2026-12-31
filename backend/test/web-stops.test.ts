import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { test } from 'node:test'
import { MemoryJobStore, type Job } from '../src/job-store.ts'
import { DAY_MAX_CALLS, MONTH_MAX_CALLS, NO_SEEKER_SHARE } from '../src/recap-jobs.ts'
import { MemoryStore } from '../src/store.ts'
import { mayKeep, WEB_DAY_MAX_CALLS, WEB_KEEP_MAX_TRADES, WEB_MAX_IN_LINE, WEB_MONTH_MAX_CALLS, WEB_POOL, webStops } from '../src/web-stops.ts'

const NOON = Date.UTC(2026, 11, 25, 12)
const LIMITS = { maxMarks: 1_000, maxDayJobs: 5, maxDayCalls: DAY_MAX_CALLS * NO_SEEKER_SHARE, maxMonthCalls: MONTH_MAX_CALLS }
const newJob = (owner: string, at = NOON): Job => ({ id: randomBytes(12).toString('hex'), owner, key: 'k', wallets: ['w'], timeZone: 'UTC', status: 'queued', createdAt: at, touchedAt: 0, claims: 0, done: 0, calls: 0, rows: 0 })
function make() {
  const clock = { now: NOON }
  const cache = new MemoryStore(() => clock.now)
  const inner = new MemoryJobStore(() => clock.now, cache)
  return { clock, cache, inner, store: webStops(inner, () => clock.now) }
}

test('many visitors share one pool of calls, reserved before they are made; the app has its own', async () => {
  const { store, inner } = make()
  const parts = await Promise.all(Array.from({ length: 200 }, (_, i) => store.ownerReserve(`web:${i}`, 1_000, 1_000)))
  const got = parts.reduce((sum, part) => sum + part.granted, 0)
  assert.equal(got, WEB_DAY_MAX_CALLS)
  assert.equal((await store.ownerReserve('web:late', 100, 1_000)).granted, 0)
  assert.equal((await store.ownerReserve('AppWallet', 100, 1_000)).granted, 100)
  const { day } = await inner.ownerReserve('x', 0, 1)
  await store.ownerRelease('web:0', day, 400)
  assert.equal(await inner.ownerCalls(WEB_POOL, 0), WEB_DAY_MAX_CALLS - 400)
  await store.ownerRelease('AppWallet', day, 100)
  assert.equal(await inner.ownerCalls(WEB_POOL, 0), WEB_DAY_MAX_CALLS - 400, 'the app gives nothing to the pool')
})

test('what a visitor may not have goes back to the pool', async () => {
  const { store, inner } = make()
  assert.equal((await store.ownerReserve('web:a', 100, 30)).granted, 30)
  assert.equal(await inner.ownerCalls(WEB_POOL, 0), 30)
  await store.ownerCalls('web:a', 5)
  assert.equal(await inner.ownerCalls(WEB_POOL, 0), 35, 'calls added later count too')
})

test('with the share of the day or the web\'s month used up a web recap is refused and never waits', async () => {
  const yesterday = NOON - 24 * 60 * 60_000
  for (const [calls, at] of [[LIMITS.maxDayCalls, NOON], [WEB_MONTH_MAX_CALLS, yesterday]]) {
    const { store, inner, cache, clock } = make()
    clock.now = at
    await inner.addUsage({ recaps: 0, botHits: 0, ms: 0, calls })
    clock.now = NOON
    const job = newJob('web:a')
    assert.equal(await store.admit(job, [], LIMITS), 'busy')
    assert.equal(await inner.get(job.id), null)
    await cache.setMany([['kept', 1]], 60_000)
    assert.equal(await store.admit(newJob('web:a'), [], { ...LIMITS, keptKeys: ['kept'] }), 'ok', 'a wallet read before costs almost nothing')
    assert.equal(await store.admit(newJob('AppWallet'), [], { ...LIMITS, maxDayCalls: DAY_MAX_CALLS }), 'ok')
  }
})

test('the line for web recaps has an end, also for a hundred at the same moment', async () => {
  const { store, clock } = make()
  const flood = await Promise.all(Array.from({ length: 100 }, (_, i) => store.admit(newJob(`web:${i}`), [], LIMITS)))
  assert.equal(flood.filter((answer) => answer === 'ok').length, WEB_MAX_IN_LINE)
  assert.equal(flood.filter((answer) => answer === 'busy').length, 100 - WEB_MAX_IN_LINE)
  assert.equal(await store.admit(newJob('AppWallet'), [], LIMITS), 'ok')
  clock.now += 61_000
  assert.equal(await store.admit(newJob('web:later', clock.now), [], LIMITS), 'ok')
})

test('with the pool empty nothing starts on the web, also not a wallet that was read before', async () => {
  const { store, inner, cache } = make()
  await inner.ownerCalls(WEB_POOL, WEB_DAY_MAX_CALLS)
  await cache.setMany([['kept', 1]], 60_000)
  const job = newJob('web:a')
  assert.equal(await store.admit(job, [], { ...LIMITS, keptKeys: ['kept'] }), 'busy')
  assert.equal(await inner.get(job.id), null)
  assert.equal(await store.admit(newJob('AppWallet'), [], LIMITS), 'ok')
})

test('the web alone can never use up the day or the month of app users without a Seeker', () => {
  assert.ok(WEB_DAY_MAX_CALLS <= (DAY_MAX_CALLS * NO_SEEKER_SHARE) / 2)
  // Past its month nothing new starts; what still runs then is at most one day of the pool.
  assert.ok(WEB_MONTH_MAX_CALLS + WEB_DAY_MAX_CALLS < MONTH_MAX_CALLS * NO_SEEKER_SHARE)
})

test('a very big wallet read for the web is not kept, the app keeps all', () => {
  assert.equal(mayKeep('web:a', WEB_KEEP_MAX_TRADES), true)
  assert.equal(mayKeep('web:a', WEB_KEEP_MAX_TRADES + 1), false)
  assert.equal(mayKeep('AppWallet', 25_000), true)
})
