import { createContext, useContext } from 'react'
import type { JobState, SolYear } from '@/utils/api'

// One opening of the story: whose recap it is, and the ways back to the landing page.
export interface Visit {
  wallet: string
  // What the chip on top says: the name, the short address or "Sample wallet".
  label: string
  // The name the visitor typed, when it was a name.
  name: string | null
  // The first answer of the server, asked for by the landing page. Null for the sample.
  job: (JobState & { sol?: SolYear }) | null
  example: boolean
  sample: { wallet: string; label: string }
  onClose: () => void
  // Back to the landing with an empty field.
  onChange: () => void
  onStore: () => void
  // Set by the story itself: the same page, now with the sample wallet.
  onSample: () => void
}

let current: Visit | null = null
export const setVisit = (visit: Visit | null) => {
  current = visit
}
export const getVisit = () => current

export const VisitContext = createContext<Visit>({} as Visit)
export const useVisit = () => useContext(VisitContext)
