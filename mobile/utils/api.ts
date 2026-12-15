// Talks to our own backend. The app never calls Coingecko itself and holds no API key.

import { AppConfig } from '@/constants/app-config'
import { inFront, justCameBack } from '@/utils/app-front'

// The hosted backend. To work against a backend on the Mac instead, put
// EXPO_PUBLIC_BACKEND_URL=http://localhost:8787 into mobile/.env.local and run
// `adb reverse tcp:8787 tcp:8787`.
export const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL ?? 'https://purrfolio-recap.vercel.app'

export class ApiError extends Error {
  status: number
  // A short word some answers carry next to the status, like "empty".
  reason: string | null
  // The whole answer, when it was JSON. A waiting recap comes as a refusal with its job in it.
  data: unknown
  constructor(status: number, message: string, reason: string | null = null, data: unknown = null) {
    super(message)
    this.status = status
    this.reason = reason
    this.data = data
  }
}

interface RequestOptions {
  method?: string
  token?: string
  body?: unknown
}

// How long to wait before a request is sent again right after the app came back from the wallet.
const BACK_RETRY_MS = [500, 1_500]
// A closed network fails at once. What took longer may have reached the server: not sent twice.
const FAILED_AT_ONCE_MS = 2_000

// Android 17 has no network for an app behind the wallet, nor in the first moment after it
// (utils/app-front.ts): without this the sign in said "No connection" there.
async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  for (let tries = 0; ; tries++) {
    await inFront()
    const began = Date.now()
    try {
      return await send<T>(path, options)
    } catch (error) {
      const closed = error instanceof ApiError && error.status === 0 && Date.now() - began < FAILED_AT_ONCE_MS && justCameBack()
      if (!closed || tries >= BACK_RETRY_MS.length) throw error
      await new Promise((resolve) => setTimeout(resolve, BACK_RETRY_MS[tries]))
    }
  }
}

async function send<T>(path: string, options: RequestOptions): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15_000)
  try {
    const response = await fetch(BACKEND_URL + path, {
      method: options.method ?? 'GET',
      headers: {
        'content-type': 'application/json',
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) throw new ApiError(response.status, data?.error ?? `HTTP ${response.status}`, typeof data?.reason === 'string' ? data.reason : null, data)
    return data as T
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError(0, 'network error')
  } finally {
    clearTimeout(timer)
  }
}

export interface Challenge {
  domain: string
  uri: string
  statement: string
  nonce: string
  issuedAt: string
}

// waiting: the day's recaps were used up when it was asked for; it starts by itself at resetAt.
export type JobStatus = 'waiting' | 'queued' | 'running' | 'ready' | 'not_enough_data' | 'bot' | 'failed'

export type Mood = 'extreme_fear' | 'fear' | 'neutral' | 'greed' | 'extreme_greed'

// What the story screens show. Computed on the server (backend/src/story.ts).
export interface Story {
  version: number
  first: {
    // The ticker without the "$".
    symbol: string
    time: number
    // The moment on the phone's clock. month: 0 is January. weekday: 0 is Sunday.
    month: number
    day: number
    weekday: number
    hour: number
    minute: number
    // The Coingecko Fear & Greed index of that day, 0 to 100.
    mood: { value: number; mood: Mood } | null
  } | null
  activity: {
    activeDays: number
    trades: number
    // Trades on each day of the year, 0 is 1 January.
    days: number[]
    busiest: { month: number; day: number; index: number; trades: number }
    // The busiest day hour by hour (24 numbers). Null when that day had too few trades.
    hourly: { hours: number[]; topHour: number; topHourTrades: number; mood: Mood | null } | null
    // Active days per market mood, from extreme fear to extreme greed.
    moodDays: number[] | null
  } | null
  top: {
    // The most traded tokens, the winner first, five at most.
    // `image`: the logo of the token on Coingecko, when it has one.
    // `days`: the trades of the token on each day of the year (a story from before 10 Dec has none).
    tokens: { symbol: string; trades: number; image?: string | null; days?: number[] }[]
    // Trades of the winner on each day of the year.
    days: number[]
  } | null
  // The longest hold the trades of this year show. `held`: no full sale was seen.
  // `from` and `to`: its first and last day as days of the year, 0 is 1 January.
  hold: { symbol: string; days: number; month: number; endMonth: number; from?: number; to?: number; held: boolean } | null
  // The launch years of the traded tokens: the rounded average, the oldest and the youngest.
  age: { year: number; tokens: number; oldest: { symbol: string; year: number; image?: string | null }; youngest: { symbol: string; year: number; image?: string | null } } | null
  // The tokens bought this year, and how many of them still trade.
  // `tokens`: one entry per pick, the ones that still trade first.
  standing: { picks: number; alive: number; tokens?: { symbol: string | null; name: string | null; image: string | null; alive: boolean }[] } | null
  // The groups of tokens the trades went to: the three biggest, the trades of everything else,
  // the same per month (the groups in order, then the rest), and the eras of the year.
  dna: {
    groups: { group: DnaGroup; trades: number }[]
    other: number
    total: number
    mixed: boolean
    months: number[][]
    // Per month and per block of it: the three most traded tokens, with their trades in that month.
    tops?: { symbol: string; trades: number; image: string | null }[][][]
    eras: { group: DnaGroup; quarter: number }[]
  } | null
  // A token bought this year whose holders grew three times or more since the buy.
  // `kind`: how early the buy was (early, wave, had: features/recap/story-texts.ts). A story from
  // before 14 Dec has none and reads as early.
  // `dates`: UNIX seconds of every point of `line`.
  early: { kind?: 'early' | 'wave' | 'had'; symbol: string; month: number; times: number; from: number; to: number; line: number[]; dates?: number[]; you: number } | null
  // The type of the wallets and what the year card shows.
  card: StoryCard | null
}

export type StoryCard = {
  type: 'diamond' | 'scout' | 'survivor' | 'hopper' | 'night' | 'zoomies' | 'loaf'
  // What the line under the card needs, by type.
  why: { symbol?: string | null; days?: number; held?: boolean; from?: number; to?: number; alive?: number; picks?: number; eras?: { group: DnaGroup; quarter: number }[] }
  tokens: number
  mostTraded: string | null
  busiestMonth: number
}

export type DnaGroup = 'cats' | 'memes' | 'depin' | 'ai' | 'rwa' | 'gaming' | 'infra' | 'defi' | 'majors'

export interface JobState {
  jobId: string
  status: JobStatus
  // For a job that is not finished: how many recaps are in line before it. Left out when the server does not know.
  ahead?: number
  // For a job that is not finished: when to ask again, in ms (servers from 13 Dec 2026).
  nextPollMs?: number
  // With status waiting: when it starts (ms, 00:00 UTC), and its place among the waiting ones (1 first).
  resetAt?: number
  position?: number
  wallets: number
  // With status bot: the wallet that hit the cap.
  botWallet?: string
  // With status not_enough_data: when the wallets were read, in ms (servers from 14 Dec 2026).
  readAt?: number
  // With status ready.
  story?: Story
  // For a job that is not finished: the server can send "Your Recap is ready" (build 9).
  push?: boolean
}

// The $SOL line of the year on the intro.
export interface SolYear {
  year: number
  points: number[]
  highMonth: number
  lowMonth: number
}

export function toBase64(bytes: Uint8Array): string {
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text)
}

export function fromBase64(text: string): Uint8Array {
  const binary = atob(text)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

// How a transaction that seals a goal ended. pending: not seen yet, it can still land.
// expired: it can never land. failed: it landed with an error.
export type SealStatus = 'sealed' | 'pending' | 'expired' | 'failed'

export const api = {
  // host: the host the wallet shows (AppConfig.identity), so the sign in message names it too.
  challenge: () => request<Challenge>('/auth/challenge', { method: 'POST', body: { host: AppConfig.host } }),
  verify: (input: { address: string; signedMessage: Uint8Array; signature: Uint8Array }) =>
    request<{ address: string; token: string; expiresAt: number; seeker?: boolean | null }>('/auth/verify', {
      method: 'POST',
      body: {
        address: input.address,
        signedMessage: toBase64(input.signedMessage),
        signature: toBase64(input.signature),
      },
    }),
  // Whether the signed in wallet holds a Seeker Genesis Token (servers from 15 Dec 2026). Null:
  // Solana has not answered the server yet, ask again.
  seeker: (token: string) => request<{ seeker: boolean | null }>('/seeker', { token }),
  // The recap of the example wallet, without a sign in. Asked again until it is ready. With the
  // story comes the $SOL line of the intro, when the server has it.
  example: () => request<JobState & { sol?: SolYear }>('/example'),
  startRecap: (token: string, wallets: string[], timeZone: string) =>
    request<JobState>('/recap', { method: 'POST', token, body: { wallets, timeZone } }),
  recap: (token: string, jobId: string) => request<JobState>(`/recap/${jobId}`, { token }),
  // Sealing the goal onchain (backend/src/seal.ts).
  sealInfo: (token: string) => request<{ enabled: boolean; promise: { goal: string; signature: string } | null }>('/seal', { token }),
  // `recap`: the id of the finished recap the goal belongs to. Only its owner can seal.
  sealPrepare: (token: string, goal: string, recap: string | null) => request<{ transaction: string; ticket: string }>('/seal/prepare', { method: 'POST', token, body: { goal, recap } }),
  sealConfirm: (token: string, ticket: string) => request<{ status: SealStatus; signature?: string }>('/seal/confirm', { method: 'POST', token, body: { ticket } }),
  // "Notify me" (build 9): the push token of this phone for its own job that is not done yet.
  // `push`: kept, done (the job ended already) or off.
  registerPush: (token: string, jobId: string, pushToken: string) => request<{ push: 'kept' | 'done' | 'off' }>(`/recap/${jobId}/push`, { method: 'POST', token, body: { token: pushToken } }),
  solYear: (token: string) => request<SolYear>('/market/sol', { token }),
}
