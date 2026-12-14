// The words of the DNA groups and the eras line of screen 6 and of the Hopper card. No React
// Native here, so the tests can read it.

import type { DnaGroup, Story } from '@/utils/api'

type DnaData = NonNullable<Story['dna']>

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
// Per group: the word on the disc, the name in the legend, the words under the number, the word
// in the eras line and the warm line (build notes, "DNA groups").
export const DNA_WORDS: Record<DnaGroup, { disc: string; name: string; serif: string; era: string; warm: string }> = {
  cats: { disc: 'Cats', name: 'Cat coins', serif: 'cat coins', era: 'cats', warm: 'Purrfolio approves.' },
  memes: { disc: 'Memes', name: 'Memecoins', serif: 'memecoins', era: 'memes', warm: 'You came for the jokes.' },
  depin: { disc: 'DePIN', name: 'DePIN', serif: 'DePIN', era: 'DePIN', warm: 'You like things that exist.' },
  ai: { disc: 'AI', name: 'AI agents', serif: 'AI agents', era: 'AI', warm: 'You bet on the future.' },
  rwa: {
    disc: 'RWA',
    name: 'Real world assets',
    serif: 'real world assets',
    era: 'RWA',
    warm: 'You like real things.',
  },
  gaming: { disc: 'Games', name: 'Gaming', serif: 'gaming tokens', era: 'games', warm: 'You are here to play.' },
  infra: {
    disc: 'Infra',
    name: 'Infrastructure',
    serif: 'infrastructure',
    era: 'infra',
    warm: 'Someone has to like the pipes.',
  },
  defi: { disc: 'DeFi', name: 'DeFi', serif: 'DeFi', era: 'DeFi', warm: 'You read the docs.' },
  majors: {
    disc: 'Majors',
    name: 'Big coins from other chains',
    serif: 'big coins from other chains',
    era: 'majors',
    warm: 'Old money, new chain.',
  },
}

// A month leads with a group when it has this many trades and the group this share of them
// (the same bar as the server's quarters).
const ERA_MIN_TRADES = 3
const ERA_SHARE = 0.35

// The group that leads a month: the biggest of the shown groups, with this share of its trades.
// Null for an empty month or one with no clear leader.
function leaderOf(dna: DnaData, counts: number[]): DnaGroup | null {
  const total = counts.reduce((sum, count) => sum + count, 0)
  if (total === 0) return null
  let best = -1
  dna.groups.forEach((_, index) => {
    if (best === -1 || (counts[index] ?? 0) > (counts[best] ?? 0)) best = index
  })
  if (best === -1 || (counts[best] ?? 0) / total < ERA_SHARE) return null
  return dna.groups[best].group
}

// The eras of the year by month, read from the bars: months with the same leading group are one
// era, empty months between them included. Months, not the server's quarters: a quarter put a
// September start "in summer" and an infra year that ran to July "in winter" (Foxy, 14 Dec).
export function monthEras(dna: DnaData): { group: DnaGroup; from: number; to: number }[] {
  const eras: { group: DnaGroup; from: number; to: number }[] = []
  dna.months.forEach((counts, month) => {
    const group = leaderOf(dna, counts)
    if (!group) return
    const total = counts.reduce((sum, count) => sum + count, 0)
    const last = eras.at(-1)
    // A quiet month led by the same group carries the era on, as its bar shows (14 Dec: infra
    // bars to July read "infra until January"). Only a new era needs ERA_MIN_TRADES.
    if (last?.group === group) last.to = month
    else if (total >= ERA_MIN_TRADES) eras.push({ group, from: month, to: month })
  })
  return eras
}

// The leading groups of the months in order, quiet months too, a group in a row counted once.
function leaderRun(dna: DnaData): DnaGroup[] {
  const run: DnaGroup[] = []
  for (const counts of dna.months) {
    const group = leaderOf(dna, counts)
    if (group && run.at(-1) !== group) run.push(group)
  }
  return run
}

// "infra until July, memes from September", or for three eras "infra, then DeFi, then memes".
// Null with fewer than two eras or more than three, and when a quiet month the line leaves out
// is led by another group: the example wallet read "DeFi, with majors from August to September"
// over a November of only majors (UI check L7, build 8). The bars then speak for themselves.
export function erasLine(dna: DnaData): string | null {
  const eras = monthEras(dna)
  if (eras.length < 2 || eras.length > 3) return null
  const run = leaderRun(dna)
  if (run.length !== eras.length || run.some((group, index) => group !== eras[index].group)) return null
  if (eras.length === 2)
    return `${DNA_WORDS[eras[0].group].era} until ${MONTH_NAMES[eras[0].to]}, ${DNA_WORDS[eras[1].group].era} from ${MONTH_NAMES[eras[1].from]}`
  // A break in one group's year: "DeFi, with majors in September" ("DeFi, then majors, then DeFi"
  // read like a mistake, 14 Dec).
  if (eras[0].group === eras[2].group) {
    const { from, to } = eras[1]
    const when = from === to ? `in ${MONTH_NAMES[from]}` : `from ${MONTH_NAMES[from]} to ${MONTH_NAMES[to]}`
    return `${DNA_WORDS[eras[0].group].era}, with ${DNA_WORDS[eras[1].group].era} ${when}`
  }
  return eras.map((era) => DNA_WORDS[era.group].era).join(', then ')
}

// The Hopper card when the eras line cannot be said: the eras in order, no months (build 8).
export function hopLine(dna: DnaData): string | null {
  const eras = monthEras(dna).slice(0, 4)
  return eras.length < 2 ? null : eras.map((era) => DNA_WORDS[era.group].era).join(', then ')
}
