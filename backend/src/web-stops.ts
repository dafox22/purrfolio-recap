// The stops of all web visitors together, around the job store (server.ts). A visitor is only a
// network address, so the stops of one owner (recap-jobs.ts) do not hold back somebody with many of
// them. Jobs of the app go through untouched.
//
// 1. One pool of calls a day for the whole web, reserved before the calls are made, also while a
//    recap runs. It lives in the same table as the calls of an owner, under a name of its own.
// 2. A web recap never waits for the next day: there it would stand before recaps of the app and
//    use the next day's calls. It is refused as busy.
// 3. While many recaps are in line, no new web recap joins them.
// A wallet that was read before costs almost nothing, so 2 and 3 do not hold it (as in admit()).

import type { AdmitLimits, Job, JobStore } from './job-store.ts'
import { DAY_MAX_CALLS, NO_SEEKER_SHARE } from './recap-jobs.ts'

export const WEB_OWNER = 'web:'
export const WEB_POOL = 'all web visitors'
export const WEB_DAY_MAX_CALLS = Math.floor(DAY_MAX_CALLS * NO_SEEKER_SHARE)
export const WEB_MAX_IN_LINE = 30
// As in recap-jobs.ts: a job is in line while it is worked on or asked for.
const IN_LINE_MS = 60_000
// A job that was just let in is not touched yet, so the store does not count it.
const JUST_IN_MS = 3_000
const DAY_CALLS_KEEP_MS = 10_000
const NEVER = 2_000_000_000

export function webStops(store: JobStore, now: () => number = Date.now): JobStore {
  const isWeb = (owner: string) => owner.startsWith(WEB_OWNER)
  let justIn: number[] = []
  let dayCalls: { at: number; calls: number } | null = null
  // Admissions of this process go one after the other, or a hundred at once would each see an empty line.
  let last: Promise<unknown> = Promise.resolve()

  // The calls of the web and the app together, as the day's stop counts them.
  const callsToday = async () => {
    if (!dayCalls || now() - dayCalls.at > DAY_CALLS_KEEP_MS || now() < dayCalls.at) dayCalls = { at: now(), calls: (await store.alertCounts(NEVER)).dayCalls }
    return dayCalls.calls
  }

  const full = async (job: Job, limits: AdmitLimits) => {
    justIn = justIn.filter((at) => now() - at < JUST_IN_MS)
    if (justIn.length >= WEB_MAX_IN_LINE) return true
    if ((await store.ahead(job, now() - IN_LINE_MS)) + justIn.length >= WEB_MAX_IN_LINE) return true
    if ((await store.ownerCalls(WEB_POOL, 0)) >= WEB_DAY_MAX_CALLS) return true
    return (await callsToday()) >= limits.maxDayCalls
  }

  const admit: JobStore['admit'] = (job, marks, limits) => {
    if (!isWeb(job.owner)) return store.admit(job, marks, limits)
    const answer = last.then(async () => {
      // No calls left in the month means: only wallets that were read before. That is the rule here.
      const maxMonthCalls = (await full(job, limits)) ? 0 : limits.maxMonthCalls
      const admission = await store.admit(job, marks, { ...limits, maxMonthCalls, maxDayCalls: NEVER })
      if (admission === 'ok') justIn.push(now())
      return admission
    })
    last = answer.catch(() => {})
    return answer
  }

  const ownerReserve: JobStore['ownerReserve'] = async (owner, want, max) => {
    if (!isWeb(owner)) return store.ownerReserve(owner, want, max)
    const pool = await store.ownerReserve(WEB_POOL, want, WEB_DAY_MAX_CALLS)
    if (pool.granted <= 0) return pool
    try {
      const own = await store.ownerReserve(owner, pool.granted, max)
      if (own.granted < pool.granted) await store.ownerRelease(WEB_POOL, pool.day, pool.granted - own.granted)
      return own
    } catch (error) {
      await store.ownerRelease(WEB_POOL, pool.day, pool.granted).catch(() => {})
      throw error
    }
  }

  const ownerRelease: JobStore['ownerRelease'] = async (owner, day, calls) => {
    await store.ownerRelease(owner, day, calls)
    if (isWeb(owner)) await store.ownerRelease(WEB_POOL, day, calls)
  }

  const ownerCalls: JobStore['ownerCalls'] = async (owner, add) => {
    if (isWeb(owner) && add > 0) await store.ownerCalls(WEB_POOL, add)
    return store.ownerCalls(owner, add)
  }

  const own: Partial<JobStore> = { admit, ownerReserve, ownerRelease, ownerCalls }
  return new Proxy(store, {
    get(target, name) {
      const mine = own[name as keyof JobStore]
      if (mine) return mine
      const value = Reflect.get(target, name)
      return typeof value === 'function' ? value.bind(target) : value
    },
  })
}
