import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CallCapError, Coingecko } from '../src/coingecko.ts'
import { MemoryJobStore } from '../src/job-store.ts'
import { OWNER_RESERVE_STEP, OwnerBudget } from '../src/owner-budget.ts'
import { hasRoom } from '../src/flight.ts'

const NOW = Date.UTC(2026, 11, 13, 12)
const OWNER = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'

function setup(clock = () => NOW) {
  let requests = 0
  const coingecko = new Coingecko({
    apiKey: 'test',
    fetchFn: (async () => {
      requests++
      return Response.json({ ok: true })
    }) as unknown as typeof fetch,
    sleep: async () => {},
    maxPerMinute: 1_000_000,
    maxConcurrent: 1_000,
  })
  const store = new MemoryJobStore(clock)
  const lines: string[] = []
  const budget = (limit = 1_000) => new OwnerBudget({ store, owner: OWNER, limit, dayMax: 1_000, log: (line) => lines.push(line) })
  // Makes up to `n` calls on the counter, all at once; returns how many were made.
  const spend = async (counter: Awaited<ReturnType<OwnerBudget['counter']>>, n: number) => {
    const results = await Promise.allSettled(Array.from({ length: n }, () => coingecko.get('/ping', counter)))
    for (const result of results) if (result.status === 'rejected') assert.ok(result.reason instanceof CallCapError)
    return results.filter((result) => result.status === 'fulfilled').length
  }
  return { store, lines, budget, spend, requests: () => requests }
}

test('the day is reserved in parts of 100 as the calls are made, one request for room at a time, and the rest is given back', async () => {
  assert.equal(OWNER_RESERVE_STEP, 100)
  const { store, budget, spend } = setup()
  let reserves = 0
  const reserve = store.ownerReserve.bind(store)
  store.ownerReserve = (...args) => {
    reserves++
    return reserve(...args)
  }
  const owner = budget()
  const counter = await owner.counter()
  assert.equal(counter.max, 100)
  assert.equal(await store.ownerCalls(OWNER, 0), 100)
  assert.equal(await spend(counter, 250), 250)
  assert.equal(reserves, 3)
  assert.equal(counter.max, 300)
  await owner.settle(counter.calls)
  assert.equal(await store.ownerCalls(OWNER, 0), 250)
})

test('five workers of one wallet at once: together exactly the day, never past it', async () => {
  const { store, budget, spend, requests } = setup()
  const owners = Array.from({ length: 5 }, () => budget())
  const counters = await Promise.all(owners.map((owner) => owner.counter()))
  const made = await Promise.all(counters.map((counter) => spend(counter, 400)))
  assert.equal(made.reduce((a, b) => a + b, 0), 1_000)
  assert.equal(requests(), 1_000)
  await Promise.all(owners.map((owner, i) => owner.settle(counters[i].calls)))
  assert.equal(await store.ownerCalls(OWNER, 0), 1_000)
  // The day is used up: a new worker gets nothing and makes no call.
  const late = await budget().counter()
  assert.equal(late.max, 0)
  assert.equal(hasRoom(late), false)
  assert.equal(await spend(late, 1), 0)
  assert.equal(requests(), 1_000)
})

test("the recap's own ceiling holds too, and room left to ask for counts as room", async () => {
  const { store, budget, spend } = setup()
  const owner = budget(150)
  const counter = await owner.counter()
  assert.equal(await spend(counter, 100), 100)
  assert.equal(counter.calls, counter.max)
  assert.equal(hasRoom(counter), true, 'more may come')
  assert.equal(await spend(counter, 100), 50)
  assert.equal(hasRoom(counter), false)
  await owner.settle(counter.calls)
  assert.equal(await store.ownerCalls(OWNER, 0), 150)
})

test('the database down at the start: the recap keeps its own ceiling and its calls are added when it stops', async () => {
  const { store, lines, budget, spend } = setup()
  const reserve = store.ownerReserve.bind(store)
  store.ownerReserve = async () => Promise.reject(new Error('db down'))
  const owner = budget(300)
  const counter = await owner.counter()
  assert.equal(counter.max, 300)
  assert.equal(await spend(counter, 40), 40)
  store.ownerReserve = reserve
  await owner.settle(counter.calls)
  assert.equal(await store.ownerCalls(OWNER, 0), 40)
  assert.deepEqual(lines, ['owner calls were not reserved'])
})

test('the database down for the next part: the recap goes on to its own ceiling, and only the calls past its reservation are added', async () => {
  const { store, lines, budget, spend } = setup()
  const reserve = store.ownerReserve.bind(store)
  let n = 0
  store.ownerReserve = (...args) => (n++ === 0 ? reserve(...args) : Promise.reject(new Error('db down')))
  const owner = budget(400)
  const counter = await owner.counter()
  assert.equal(await spend(counter, 250), 250)
  assert.equal(counter.max, 400)
  await owner.settle(counter.calls)
  assert.equal(await store.ownerCalls(OWNER, 0), 250)
  assert.deepEqual(lines, ['owner calls were not reserved'])
})

test('giving back or adding that fails is logged and never throws', async () => {
  const { store, lines, budget, spend } = setup()
  store.ownerRelease = async () => Promise.reject(new Error('db down'))
  const owner = budget()
  const counter = await owner.counter()
  await spend(counter, 10)
  await owner.settle(counter.calls)
  // The wallet loses the 90 it did not use, for today: the stop holds, a little early.
  assert.equal(await store.ownerCalls(OWNER, 0), 100)
  store.ownerReserve = async () => Promise.reject(new Error('db down'))
  store.ownerCalls = async () => Promise.reject(new Error('db down'))
  const down = budget()
  const other = await down.counter()
  await spend(other, 10)
  await down.settle(other.calls)
  assert.deepEqual(lines, ['owner calls were not given back', 'owner calls were not reserved', 'owner calls were not saved'])
})

test('a worker over midnight gives back on the newest day first', async () => {
  let clock = Date.UTC(2026, 11, 13, 23, 59)
  const { store, budget, spend } = setup(() => clock)
  const owner = budget()
  const counter = await owner.counter()
  await spend(counter, 100)
  clock = Date.UTC(2026, 11, 14, 0, 1)
  await spend(counter, 30)
  await owner.settle(counter.calls)
  assert.equal(await store.ownerCalls(OWNER, 0), 30)
  clock = Date.UTC(2026, 11, 13, 23, 59)
  assert.equal(await store.ownerCalls(OWNER, 0), 100)
})
