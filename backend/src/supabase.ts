// The hosted storage: jobs, the shared cache, the shared Coingecko limit and usage numbers in
// Supabase (Postgres). Tables and functions are in supabase/schema.sql.
// The secret key stays on the server. Errors here never carry a wallet address.

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { AdmitLimits, Job, JobPart, JobStore, Usage } from './job-store.ts'
import type { LiveSeal, PromiseStore, SealedPromise, SealTake } from './seal.ts'
import type { Store } from './store.ts'

class StorageError extends Error {}

// Supabase answers with { data, error }. This turns an error into a throw, with a short text.
async function ask<T>(what: string, request: PromiseLike<{ data: T; error: { message: string; code?: string } | null }>): Promise<T> {
  const { data, error } = await request
  if (error) throw new StorageError(`storage: ${what} failed (${error.code ?? 'no code'})`)
  return data
}

type Row = Record<string, any>

function toJob(row: Row): Job {
  return {
    id: row.id,
    owner: row.owner,
    key: row.key,
    wallets: row.wallets,
    timeZone: row.time_zone,
    status: row.status,
    createdAt: Date.parse(row.created_at),
    touchedAt: Date.parse(row.touched_at),
    claims: row.claims,
    done: row.done,
    calls: row.calls,
    rows: row.rows,
    summary: row.summary ?? undefined,
    botWallet: row.bot_wallet ?? undefined,
    story: row.story ?? undefined,
    runDay: row.run_day ?? undefined,
  }
}

function toRow(patch: Partial<Job>): Row {
  const row: Row = {}
  if (patch.id !== undefined) row.id = patch.id
  if (patch.owner !== undefined) row.owner = patch.owner
  if (patch.key !== undefined) row.key = patch.key
  if (patch.wallets !== undefined) row.wallets = patch.wallets
  if (patch.timeZone !== undefined) row.time_zone = patch.timeZone
  if (patch.status !== undefined) row.status = patch.status
  if (patch.createdAt !== undefined) row.created_at = new Date(patch.createdAt).toISOString()
  if (patch.touchedAt !== undefined) row.touched_at = new Date(patch.touchedAt).toISOString()
  if (patch.claims !== undefined) row.claims = patch.claims
  if (patch.done !== undefined) row.done = patch.done
  if (patch.calls !== undefined) row.calls = patch.calls
  if (patch.rows !== undefined) row.rows = patch.rows
  if (patch.summary !== undefined) row.summary = patch.summary
  if (patch.botWallet !== undefined) row.bot_wallet = patch.botWallet
  if (patch.story !== undefined) row.story = patch.story
  if (patch.runDay !== undefined) row.run_day = patch.runDay
  return row
}

function toUsage(rows: Row[] | null): Usage {
  const row = rows?.[0] ?? {}
  return { recaps: Number(row.recaps ?? 0), botHits: Number(row.bot_hits ?? 0), calls: Number(row.calls ?? 0), ms: Number(row.ms ?? 0) }
}

class SupabaseStore implements Store {
  private db: SupabaseClient
  constructor(db: SupabaseClient) {
    this.db = db
  }

  async getMany<T>(keys: string[]): Promise<Map<string, T>> {
    const found = new Map<string, T>()
    if (keys.length === 0) return found
    const rows = await ask<Row[] | null>('cache read', this.db.rpc('cache_get', { keys }))
    for (const row of rows ?? []) found.set(row.key, row.value as T)
    return found
  }

  async setMany<T>(entries: [string, T][], keepMs: number): Promise<void> {
    if (entries.length === 0) return
    await ask('cache write', this.db.rpc('cache_set', { entries, keep_seconds: keepMs / 1000 }))
  }

  async take<T>(key: string): Promise<T | null> {
    return ((await ask<unknown>('cache take', this.db.rpc('cache_take', { wanted: key }))) as T | null) ?? null
  }

  async claim(key: string, keepMs: number): Promise<boolean> {
    return (await ask<unknown>('cache claim', this.db.rpc('cache_claim', { wanted: key, keep_seconds: keepMs / 1000 }))) === true
  }
}

class SupabaseJobStore implements JobStore {
  private db: SupabaseClient
  constructor(db: SupabaseClient) {
    this.db = db
  }

  // The database decides under a lock, with its own clock and its own counts.
  // Admission and the new job in one step, under the owner's lock (recap_admit_job).
  async admit(job: Job, marks: string[], limits: AdmitLimits) {
    const answer = await ask<unknown>(
      'recap admit',
      this.db.rpc('recap_admit_job', {
        job: toRow(job),
        marks,
        kept_keys: limits.keptKeys ?? [],
        max_marks: limits.maxMarks,
        max_day_jobs: limits.maxDayJobs,
        max_day_calls: limits.maxDayCalls,
        max_month_calls: limits.maxMonthCalls,
      }),
    )
    if (answer === 'ok' || answer === 'wait' || answer === 'busy' || answer === 'daily' || answer === 'wallets') return answer
    throw new StorageError('storage: recap admit gave no answer')
  }

  async create(job: Job) {
    await ask('job create', this.db.from('jobs').insert(toRow(job)))
  }

  async get(id: string) {
    const row = await ask<Row | null>('job read', this.db.from('jobs').select('*').eq('id', id).maybeSingle())
    return row ? toJob(row) : null
  }

  async findFresh(owner: string, key: string, since: number) {
    const rows = await ask<Row[] | null>(
      'job find',
      this.db
        .from('jobs')
        .select('*')
        .eq('owner', owner)
        .eq('key', key)
        .neq('status', 'failed')
        .gte('created_at', new Date(since).toISOString())
        .order('created_at', { ascending: false })
        .limit(1),
    )
    return rows?.[0] ? toJob(rows[0]) : null
  }

  // The database's own clock decides what is stale, so the callers' clocks do not have to agree.
  async claim(id: string, staleBefore: number) {
    const staleSeconds = Math.max(0, (Date.now() - staleBefore) / 1000)
    const rows = await ask<Row[] | null>('job claim', this.db.rpc('job_claim', { job_id: id, stale_seconds: staleSeconds }))
    return rows?.[0] ? toJob(rows[0]) : null
  }

  async update(id: string, patch: Partial<Job>) {
    await ask('job update', this.db.from('jobs').update({ touched_at: new Date().toISOString(), ...toRow(patch) }).eq('id', id))
  }

  // The status check is part of the update, so the database lets only one request reopen a job.
  async reopen(id: string) {
    const rows = await ask<Row[] | null>(
      'job reopen',
      this.db
        .from('jobs')
        .update(toRow({ status: 'queued', done: 0, rows: 0, claims: 0, touchedAt: 0 }))
        .eq('id', id)
        .eq('status', 'ready')
        .select('id'),
    )
    return (rows?.length ?? 0) > 0
  }

  // A count only: no row of another job is read.
  async ahead(job: Job, aliveSince: number) {
    const { count, error } = await this.db
      .from('jobs')
      .select('id', { count: 'exact', head: true })
      .in('status', ['queued', 'running'])
      .neq('id', job.id)
      .lt('created_at', new Date(job.createdAt).toISOString())
      .gte('touched_at', new Date(aliveSince).toISOString())
    if (error || count === null) throw new StorageError(`storage: job line failed (${error?.code ?? 'no code'})`)
    return count
  }

  // A count only: no row of another job is read.
  async waitingPlace(job: Job) {
    const at = new Date(job.createdAt).toISOString()
    const { count, error } = await this.db
      .from('jobs')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'waiting')
      .or(`created_at.lt.${at},and(created_at.eq.${at},id.lt.${job.id})`)
    if (error || count === null) throw new StorageError(`storage: waiting place failed (${error?.code ?? 'no code'})`)
    return count + 1
  }

  // The database takes the first waiting job under a row lock and decides with its own clock
  // whether its day has come, so two callers never get the same job.
  async unwait() {
    const rows = await ask<Row[] | null>('job unwait', this.db.rpc('job_unwait'))
    return rows?.[0] ? toJob(rows[0]) : null
  }

  async stalled(staleBefore: number, limit: number) {
    const rows = await ask<Row[] | null>(
      'job stalled',
      this.db
        .from('jobs')
        .select('id')
        .not('run_day', 'is', null)
        .in('status', ['queued', 'running'])
        .lte('touched_at', new Date(staleBefore).toISOString())
        .order('created_at')
        .limit(limit),
    )
    return (rows ?? []).map((row) => String(row.id))
  }

  async savePart(id: string, part: JobPart) {
    await ask('job part write', this.db.from('job_parts').upsert({ job_id: id, index: part.index, rows: part.rows, decisions: part.decisions }))
  }

  async parts(id: string) {
    const rows = await ask<Row[] | null>('job part read', this.db.from('job_parts').select('index, rows, decisions').eq('job_id', id).order('index'))
    return (rows ?? []).map((row) => ({ index: row.index, rows: row.rows, decisions: row.decisions }))
  }

  async dropParts(id: string) {
    await ask('job part drop', this.db.from('job_parts').delete().eq('job_id', id))
  }

  async addUsage(usage: Usage) {
    const rows = await ask<Row[] | null>(
      'usage write',
      this.db.rpc('usage_add', { add_recaps: usage.recaps, add_bot_hits: usage.botHits, add_calls: usage.calls, add_ms: Math.round(usage.ms) }),
    )
    return toUsage(rows)
  }

  async ownerCalls(owner: string, add: number) {
    const total = await ask<number | null>('owner calls', this.db.rpc('owner_calls_add', { who: owner, add_calls: Math.max(0, Math.round(add)) }))
    return Number(total ?? 0)
  }

  async ownerReserve(owner: string, want: number, max: number) {
    const row = await ask<{ day?: unknown; granted?: unknown } | null>('owner calls reserve', this.db.rpc('owner_calls_reserve', { who: owner, want: Math.max(0, Math.round(want)), max_calls: max }))
    const granted = Number(row?.granted)
    if (typeof row?.day !== 'string' || !Number.isSafeInteger(granted) || granted < 0) throw new StorageError('storage: owner calls reserve gave no answer')
    return { day: row.day, granted }
  }

  async ownerRelease(owner: string, day: string, calls: number) {
    await ask('owner calls release', this.db.rpc('owner_calls_release', { who: owner, on_day: day, give_back: Math.max(0, Math.round(calls)) }))
  }

  async alertCounts(ownerMax: number) {
    const row = await ask<Record<string, unknown> | null>('alert counts', this.db.rpc('alert_counts', { owner_max: ownerMax }))
    const count = (name: string) => Number(row?.[name] ?? 0) || 0
    return { dayCalls: count('day_calls'), monthCalls: count('month_calls'), ownersSpent: count('owners_spent'), newOwners: count('new_owners'), created: count('created'), failed: count('failed') }
  }
}

// The goals sealed onchain and the tries of each wallet (tables promises and seal_tries).
class SupabasePromiseStore implements PromiseStore {
  private db: SupabaseClient
  constructor(db: SupabaseClient) {
    this.db = db
  }

  // The first promise of a wallet for a year stays: a row that is there is not written over.
  async save(promise: SealedPromise) {
    await ask(
      'promise write',
      this.db
        .from('promises')
        .upsert(
          { wallet: promise.wallet, year: promise.year, goal: promise.goal, signature: promise.signature, created_at: new Date(promise.createdAt).toISOString() },
          { onConflict: 'wallet,year', ignoreDuplicates: true },
        ),
    )
    return (await this.get(promise.wallet, promise.year)) ?? promise
  }

  async get(wallet: string, year: number) {
    const row = await ask<Row | null>('promise read', this.db.from('promises').select('*').eq('wallet', wallet).eq('year', year).maybeSingle())
    return row ? { wallet: row.wallet, year: row.year, goal: row.goal, signature: row.signature, createdAt: Date.parse(row.created_at) } : null
  }

  // The database decides under a lock, so two requests at once cannot both take the last try,
  // and a wallet never has two live transactions.
  async take(wallet: string, tries: number, holdMs: number): Promise<SealTake> {
    const answer = (await ask<unknown>('seal take', this.db.rpc('seal_take', { who: wallet, tries, hold_seconds: holdMs / 1000 }))) as Record<string, unknown> | null
    const live = answer?.live as Record<string, unknown> | undefined
    if (live && typeof live.signature === 'string' && typeof live.blockhash === 'string' && typeof live.goal === 'string') {
      return { live: { signature: live.signature, blockhash: live.blockhash, goal: live.goal, lastValidBlockHeight: Number(live.lastValidBlockHeight), at: Number(live.at) } }
    }
    if (answer?.ok === true) return { ok: true }
    if (answer?.limit === true) return { limit: true }
    return { busy: true }
  }

  async put(wallet: string, live: LiveSeal | null, giveBack: boolean) {
    await ask('seal put', this.db.rpc('seal_put', { who: wallet, new_live: live, give_back: giveBack }))
  }
}

// What Vercel's Hobby plan gives per month. The daily check warns when a month gets close.
const MONTH_FUNCTION_HOURS = 180
const MONTH_COINGECKO_CREDITS = 500_000

export function connectSupabase(url: string, secretKey: string) {
  const db = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } })
  return {
    store: new SupabaseStore(db) as Store,
    jobs: new SupabaseJobStore(db) as JobStore,
    promises: new SupabasePromiseStore(db) as PromiseStore,
    // The shared Coingecko limit: all function instances count in one place.
    reserve: async (maxPerMinute: number, wanted: number): Promise<number> =>
      Number((await ask<unknown>('rate reserve', db.rpc('rate_reserve', { max_per_minute: maxPerMinute, wanted }))) ?? 0),
    // Clears old rows and looks at the month's usage. Recap work is only a part of all function
    // time (polls add to it), so the warning comes early.
    daily: async () => {
      const month = toUsage(await ask<Row[] | null>('daily cleanup', db.rpc('daily_cleanup')))
      const hours = month.ms / 3_600_000
      if (hours > MONTH_FUNCTION_HOURS * 0.5) console.warn(`usage warning: recap work took ${hours.toFixed(1)} function hours this month`)
      if (month.calls > MONTH_COINGECKO_CREDITS * 0.7) console.warn(`usage warning: ${month.calls} Coingecko calls this month`)
      return { month: { recaps: month.recaps, botHits: month.botHits, calls: month.calls, functionHours: Math.round(hours * 100) / 100 } }
    },
  }
}
