// Story screen 6, the 2026 DNA: which groups of tokens the trades went to (build notes, "DNA
// groups"). Counted by trades, not by money. A trade counts once for every token in it.

import { DNA_ORDER, type DnaGroup, type DnaResult } from './dna.ts'

export interface DnaShare {
  group: DnaGroup
  trades: number
}

// A stretch of the year led by one group. `quarter` is where it began: 0 is January to March.
export interface DnaEra {
  group: DnaGroup
  quarter: number
}

// A token in one block of the chart: its trades in that month.
export interface DnaToken {
  symbol: string
  trades: number
  // The logo of the token, when Coingecko has one.
  image: string | null
}

export interface Dna {
  // The three biggest groups, the biggest first. Fewer when the wallets traded fewer groups.
  groups: DnaShare[]
  // Trades of every other group and of tokens without a group.
  other: number
  total: number
  // True when the biggest group has under 35% of the trades.
  mixed: boolean
  // Per month of the year: the trades of each of `groups`, then of everything else.
  months: number[][]
  // Per month and per block of it (the same order as `months`): the three most traded tokens.
  // A token without a ticker cannot be named, so a block can have fewer, or none.
  tops: DnaToken[][][]
  eras: DnaEra[]
}

export const DNA_TOP_TOKENS = 3

export interface DnaName {
  symbol: string | null
  image: string | null
}

export const MIN_DNA_TOKENS = 5
export const MIN_GROUPED_SHARE = 0.7
export const MIXED_UNDER = 0.35
// A quarter has a leading group when it has this many trades and the group this share of them.
const MIN_ERA_TRADES = 3
const ERA_SHARE = 0.35

// One trade of one token: the month it happened in and the group of the token.
export interface DnaTrade {
  token: string
  month: number
  group: DnaResult
}

export function buildDna(trades: DnaTrade[], nameOf: (token: string) => DnaName = () => ({ symbol: null, image: null })): Dna | null {
  const counted = trades.filter((trade) => trade.group !== 'excluded')
  const tokens = new Set(counted.map((trade) => trade.token))
  if (tokens.size < MIN_DNA_TOKENS) return null

  const perGroup = new Map<DnaGroup, number>()
  for (const trade of counted) if (trade.group !== 'other') perGroup.set(trade.group as DnaGroup, (perGroup.get(trade.group as DnaGroup) ?? 0) + 1)
  const total = counted.length
  const grouped = [...perGroup.values()].reduce((sum, count) => sum + count, 0)
  if (grouped === 0 || grouped / total < MIN_GROUPED_SHARE) return null

  // Most trades first; with equal trades the order of the group list decides.
  const ranked = [...perGroup.entries()].sort((a, b) => b[1] - a[1] || DNA_ORDER.indexOf(a[0]) - DNA_ORDER.indexOf(b[0]))
  const groups = ranked.slice(0, 3).map(([group, count]) => ({ group, trades: count }))
  const shown = groups.map((share) => share.group)

  const months = Array.from({ length: 12 }, () => new Array(shown.length + 1).fill(0) as number[])
  // Trades per token in every block, in the order the tokens were first traded there.
  const perToken = months.map((blocks) => blocks.map(() => new Map<string, number>()))
  for (const trade of counted) {
    const place = shown.indexOf(trade.group as DnaGroup)
    const block = place < 0 ? shown.length : place
    months[trade.month][block]++
    perToken[trade.month][block].set(trade.token, (perToken[trade.month][block].get(trade.token) ?? 0) + 1)
  }
  // Most trades first; with equal trades the token that was traded first.
  const tops = perToken.map((blocks) =>
    blocks.map((block) => {
      const named: DnaToken[] = []
      for (const [token, count] of block) {
        const name = nameOf(token)
        if (name.symbol) named.push({ symbol: name.symbol, trades: count, image: name.image })
      }
      return named.sort((a, b) => b.trades - a.trades).slice(0, DNA_TOP_TOKENS)
    }),
  )

  return {
    groups,
    other: total - groups.reduce((sum, share) => sum + share.trades, 0),
    total,
    mixed: groups[0].trades / total < MIXED_UNDER,
    months,
    tops,
    eras: eras(counted),
  }
}

// The year in quarters. Quarters in a row with the same leading group are one era.
function eras(counted: DnaTrade[]): DnaEra[] {
  const found: DnaEra[] = []
  for (let quarter = 0; quarter < 4; quarter++) {
    const inQuarter = counted.filter((trade) => Math.floor(trade.month / 3) === quarter)
    if (inQuarter.length < MIN_ERA_TRADES) continue
    const perGroup = new Map<DnaGroup, number>()
    for (const trade of inQuarter) if (trade.group !== 'other') perGroup.set(trade.group as DnaGroup, (perGroup.get(trade.group as DnaGroup) ?? 0) + 1)
    const leader = [...perGroup.entries()].sort((a, b) => b[1] - a[1] || DNA_ORDER.indexOf(a[0]) - DNA_ORDER.indexOf(b[0]))[0]
    if (!leader || leader[1] / inQuarter.length < ERA_SHARE) continue
    if (found.at(-1)?.group !== leader[0]) found.push({ group: leader[0], quarter })
  }
  return found
}
