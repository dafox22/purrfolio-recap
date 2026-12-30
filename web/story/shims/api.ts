import type { JobState, SolYear } from '../../../mobile/utils/api'
import { getVisit } from '../visit'

// Stands in for mobile/utils/api.ts: the same words, but every request goes to our own address
// (/api/…), which passes it on to the backend. No key and no token is ever in the page.
export type * from '../../../mobile/utils/api'

export class ApiError extends Error {
  status: number
  reason: string | null
  data: unknown
  constructor(status: number, message: string, reason: string | null = null, data: unknown = null) {
    super(message)
    this.status = status
    this.reason = reason
    this.data = data
  }
}

type Answer = JobState & { sol?: SolYear }

// Never asked again sooner than this, whatever the server says.
export const POLL_MIN_MS = 2000

// Token logos come through our own server, so the page talks to nobody else.
export function ownImages<T>(value: T): T {
  if (Array.isArray(value)) return value.map(ownImages) as T
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, key === 'image' && typeof item === 'string' ? `/api/web/logo?u=${encodeURIComponent(item)}` : ownImages(item)]),
  ) as T
}

const read = (job: Answer): Answer => ({
  ...job,
  nextPollMs: Math.max(POLL_MIN_MS, typeof job.nextPollMs === 'number' ? job.nextPollMs : POLL_MIN_MS),
  // Notifications are for the app.
  push: false,
  ...(job.story ? { story: ownImages(job.story) } : {}),
})

async function request(path: string, body?: unknown): Promise<Answer> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
    })
  } catch {
    // Offline is the visitor's side, anything else is ours.
    throw new ApiError(navigator.onLine ? 503 : 0, 'no answer')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw new ApiError(response.ok ? 503 : response.status, 'refused', typeof data?.reason === 'string' ? data.reason : null, data)
  return read(data)
}

export const api = {
  example: () => request('/example'),
  startRecap: async (_token: string, wallets: string[], timeZone: string) => {
    // The landing page has asked already: its answer is the first one.
    const visit = getVisit()
    if (visit?.job) {
      const first = visit.job
      visit.job = null
      return read(first)
    }
    return request('/web/recap', { wallet: wallets[0], timeZone })
  },
  recap: (_token: string, id: string) => request(`/web/recap/${encodeURIComponent(id)}`),
  // The line of the intro comes with the story here (backend/src/web-routes.ts).
  solYear: async (_token: string): Promise<SolYear> => {
    throw new ApiError(404, 'comes with the story')
  },
}
