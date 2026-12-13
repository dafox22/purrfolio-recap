// When the app asks the server about its recap again, and what a waiting recap looks like.
// No React Native in here, so the tests can load it.
import type { JobState } from '@/utils/api'

// Foxy, 9 Dec: every 2 s while loading. Since 13 Dec the server says when to ask again
// (nextPollMs): seldom far back in line, once a minute while the recap waits for the next day.
// Within these bounds, whatever it says.
const POLL_MS = 2000
const MIN_POLL_MS = 1000
const MAX_POLL_MS = 60_000

// When to ask again: what the server says, within bounds; 2 s from a server that says nothing.
export function pollAfter(job: { nextPollMs?: unknown }): number {
  const said = typeof job.nextPollMs === 'number' && Number.isFinite(job.nextPollMs) ? job.nextPollMs : POLL_MS
  return Math.min(MAX_POLL_MS, Math.max(MIN_POLL_MS, said))
}

// A waiting recap as the server describes it, or null for any other answer.
export function waitingOf(data: unknown): { jobId: string; resetAt: number; position: number | null; nextPollMs?: number } | null {
  const job = data as Partial<JobState> | null
  if (!job || job.status !== 'waiting' || typeof job.jobId !== 'string' || typeof job.resetAt !== 'number') return null
  const position = typeof job.position === 'number' && job.position >= 1 ? Math.floor(job.position) : null
  return { jobId: job.jobId, resetAt: job.resetAt, position, nextPollMs: job.nextPollMs }
}

// 3,725 seconds is "01:02:05".
export const countdownText = (seconds: number) => {
  const left = Math.max(0, Math.floor(seconds))
  return [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60].map((part) => String(part).padStart(2, '0')).join(':')
}
