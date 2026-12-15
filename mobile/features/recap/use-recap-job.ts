import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { setStoryJob, SOL_KEY, STORY_KEY } from '@/features/recap/use-story'
import { pollAfter, waitingOf } from '@/features/recap/poll'
import { saveStory } from '@/features/recap/saved-story'
import { api, ApiError, type JobState, type JobStatus, type SolYear } from '@/utils/api'

// Follows the recap job on the server (build notes, section 16).
// - a failed request shows the error hint and is tried again after 2 s, 5 s and 15 s
// - after 15 s (Foxy, 10 Dec; 30 s before), or after the three retries failed, the screen turns to the slow state
// - every answer about a job that is not finished carries its place in line, when the server knows it
// - the job keeps running on the server either way

// Foxy, 9 Dec: poll every 2 s while loading and stop when the job is done (keeps server usage low).
// Since 13 Dec the server says when to ask again (nextPollMs): seldom far back in line, once a
// minute while the recap waits for the next day. Within these bounds, whatever it says.
const POLL_MS = 2000
const RETRY_MS = [2000, 5000, 15000]
const SLOW_AFTER_MS = 15_000

export type Outcome = Extract<JobStatus, 'ready' | 'not_enough_data' | 'bot'>

// Why the server would not start a new recap (its stops for Coingecko credits). busy: too many
// recaps were made today or this month. daily: this wallet made its recaps of the day.
// wallets: this wallet added more different wallets than one wallet may.
export type Refused = 'busy' | 'daily' | 'wallets'
const REFUSALS: readonly string[] = ['busy', 'daily', 'wallets']

export interface RecapJobView {
  slow: boolean
  retrying: boolean
  // The last request got no answer at all: the phone is offline, not the server busy (UI check T1, 14 Dec).
  offline: boolean
  // The server waits for Solana to say whether the wallet holds a Seeker Genesis Token (Foxy, 15
  // Dec). The recap is asked for again, like after any failed request.
  checkingSeeker: boolean
  outcome: Outcome | null
  // How many recaps are in line before this one, from the last answer of the server. 0: it is
  // this one's turn. Null: not known (no answer yet, the last request failed, or a server that
  // does not say it). The screen then shows no place.
  ahead: number | null
  // With the outcome bot: the wallet that trades like a bot.
  botWallet: string | null
  // With the outcome not_enough_data: when the wallets were read, in ms. Null from a server that
  // does not say it.
  readAt: number | null
  // True when the session was refused: the user has to sign in again.
  signedOut: boolean
  // Set when the server would not start the recap. Nothing is asked again after that.
  refused: Refused | null
  // Set while the recap waits for the next day (the day's recaps were used up): when it starts
  // (ms, 00:00 UTC) and its place among the waiting ones (1 first, null when not known).
  waiting: { resetAt: number; position: number | null } | null
  // The job a phone may ask to be told about: set while it is not done and the server says it can
  // send "Your Recap is ready" (build 9). Null otherwise.
  pushJob: string | null
}

// owner: the signed in wallet. A finished story is kept on the phone for it (saved-story.ts).
// example: the recap of the example wallet without a sign in (api.example). It needs no token,
// and nothing of it is kept on the phone.
export function useRecapJob(token: string | null, wallets: string[], enabled: boolean, owner: string | null = null, example = false): RecapJobView {
  const [view, setView] = useState<RecapJobView>({ slow: false, retrying: false, offline: false, checkingSeeker: false, outcome: null, ahead: null, botWallet: null, readAt: null, signedOut: false, refused: null, waiting: null, pushJob: null })
  // The wallet list as one string, so the effect below restarts only when the set really changes.
  const walletsKey = wallets.join(',')
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!enabled || (!token && !example)) return
    let alive = true
    let timer: ReturnType<typeof setTimeout> | undefined
    let jobId: string | null = null
    let failures = 0
    const patch = (next: Partial<RecapJobView>) => alive && setView((current) => ({ ...current, ...next }))
    const later = (ms: number) => {
      timer = setTimeout(step, ms)
    }
    // The slow state counts from the moment the recap is being made: not while it waits for the next day.
    let slowTimer: ReturnType<typeof setTimeout> | undefined = setTimeout(() => patch({ slow: true }), SLOW_AFTER_MS)
    let waited = false
    const wait = (job: { jobId: string; resetAt: number; position: number | null; nextPollMs?: number }) => {
      jobId = job.jobId
      failures = 0
      waited = true
      clearTimeout(slowTimer)
      slowTimer = undefined
      patch({ waiting: { resetAt: job.resetAt, position: job.position }, slow: false, retrying: false, ahead: null })
      later(pollAfter(job))
    }

    function failed() {
      // The place is as old as the last answer: without an answer it is not known.
      patch({ ahead: null })
      if (failures < RETRY_MS.length) {
        patch({ retrying: true })
        later(RETRY_MS[failures])
        failures++
        return
      }
      // The three retries are used up: slow state, and keep asking every 15 s.
      patch({ retrying: false, slow: true })
      later(15_000)
    }

    async function ask(): Promise<JobState & { sol?: SolYear }> {
      if (example || !token) return api.example()
      if (jobId) return api.recap(token, jobId)
      return api.startRecap(token, walletsKey.split(','), Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC')
    }

    async function step() {
      if (!alive) return
      try {
        const job = await ask()
        if (!alive) return
        patch({ offline: false, checkingSeeker: false, pushJob: pushJobOf(job) })
        const waiting = waitingOf(job)
        if (waiting) {
          wait(waiting)
          return
        }
        if (waited) {
          // It waited and has started now: the loading screen counts the slow state from here.
          waited = false
          patch({ waiting: null })
          slowTimer = setTimeout(() => patch({ slow: true }), SLOW_AFTER_MS)
        }
        jobId = job.jobId
        if (job.status === 'failed') {
          jobId = null
          failed()
          return
        }
        failures = 0
        if (job.status === 'ready' || job.status === 'not_enough_data' || job.status === 'bot') {
          // The story screens read their data from here.
          queryClient.setQueryData(STORY_KEY, job.status === 'ready' ? (job.story ?? null) : null)
          // The id is for sealing a goal and for going on after a restart: not for the example.
          setStoryJob(job.status === 'ready' && !example ? job.jobId : null)
          if (job.sol) queryClient.setQueryData(SOL_KEY, job.sol)
          if (job.status === 'ready' && job.story && owner) saveStory(owner, walletsKey.split(','), job.jobId, job.story)
          patch({ retrying: false, outcome: job.status, botWallet: job.botWallet ?? null, readAt: typeof job.readAt === 'number' ? job.readAt : null })
          return
        }
        patch({ retrying: false, ahead: typeof job.ahead === 'number' && job.ahead >= 0 ? Math.floor(job.ahead) : null })
        later(pollAfter(job))
      } catch (error) {
        if (!alive) return
        if (error instanceof ApiError && error.status === 401) {
          patch({ signedOut: true })
          return
        }
        // A stop of the server: asking again would get the same answer, so the screen says why.
        // Past the day's stop the server does not refuse: the recap waits for the next day.
        const waiting = error instanceof ApiError && error.status === 429 ? waitingOf(error.data) : null
        if (waiting) {
          patch({ pushJob: error instanceof ApiError ? pushJobOf(error.data) : null })
          wait(waiting)
          return
        }
        if (error instanceof ApiError && error.status === 429 && error.reason && REFUSALS.includes(error.reason)) {
          clearTimeout(slowTimer)
          patch({ refused: error.reason as Refused, retrying: false, slow: false, ahead: null })
          return
        }
        // No answer at all (status 0 from utils/api.ts): the screen talks about the connection.
        patch({ offline: error instanceof ApiError && error.status === 0, checkingSeeker: error instanceof ApiError && error.reason === 'seeker' })
        // The server forgot the job (restart): ask for it again.
        if (error instanceof ApiError && error.status === 404) jobId = null
        failed()
      }
    }

    step()
    return () => {
      alive = false
      clearTimeout(timer)
      clearTimeout(slowTimer)
    }
  }, [enabled, example, owner, queryClient, token, walletsKey])

  return view
}

// The job id when the answer says the server can tell the phone about it (build 9).
function pushJobOf(data: unknown): string | null {
  const job = data as { jobId?: unknown; push?: unknown } | null
  return job && job.push === true && typeof job.jobId === 'string' ? job.jobId : null
}
