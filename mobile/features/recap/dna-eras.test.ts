import { describe, expect, it } from 'vitest'
import { erasLine, hopLine } from '@/features/recap/dna-eras'
import type { Story } from '@/utils/api'

type DnaData = NonNullable<Story['dna']>

// Months as [defi, majors, other] trades.
function dna(months: [number, number, number][]): DnaData {
  const full = [...months, ...Array.from({ length: 12 - months.length }, () => [0, 0, 0] as [number, number, number])]
  return {
    groups: [
      { group: 'defi', trades: full.reduce((sum, month) => sum + month[0], 0) },
      { group: 'majors', trades: full.reduce((sum, month) => sum + month[1], 0) },
    ],
    other: full.reduce((sum, month) => sum + month[2], 0),
    total: full.reduce((sum, month) => sum + month[0] + month[1] + month[2], 0),
    mixed: false,
    months: full,
    tops: full.map(() => [[], [], []]),
    eras: [],
  } as unknown as DnaData
}

describe('the eras line of the DNA', () => {
  it('a break in one group: "DeFi, with majors from August to September"', () => {
    const months: [number, number, number][] = [
      [5, 0, 0],
      [4, 0, 0],
      [6, 0, 0],
      [5, 0, 0],
      [4, 0, 0],
      [5, 0, 0],
      [5, 0, 0],
      [0, 5, 0],
      [0, 4, 0],
      [6, 0, 0],
      [5, 0, 0],
      [4, 0, 0],
    ]
    expect(erasLine(dna(months))).toBe('DeFi, with majors from August to September')
  })

  it('UI check L7: a quiet November of only majors is not hidden by the line', () => {
    const months: [number, number, number][] = [
      [5, 0, 0],
      [4, 0, 0],
      [6, 0, 0],
      [5, 0, 0],
      [4, 0, 0],
      [5, 0, 0],
      [5, 0, 0],
      [0, 5, 0],
      [0, 4, 0],
      [6, 1, 0],
      [0, 2, 0],
    ]
    expect(erasLine(dna(months))).toBeNull()
  })

  it('more than three eras: no line', () => {
    const months: [number, number, number][] = [
      [5, 0, 0],
      [0, 5, 0],
      [5, 0, 0],
      [0, 5, 0],
    ]
    expect(erasLine(dna(months))).toBeNull()
  })

  it('two eras: "DeFi until March, majors from May"', () => {
    const months: [number, number, number][] = [
      [5, 0, 0],
      [4, 0, 0],
      [3, 1, 0],
      [0, 0, 0],
      [0, 5, 0],
      [0, 4, 0],
    ]
    expect(erasLine(dna(months))).toBe('DeFi until March, majors from May')
  })
})

describe('the Hopper card without an eras line', () => {
  it('names the eras in order, without months', () => {
    const months: [number, number, number][] = [
      [5, 0, 0],
      [0, 5, 0],
      [5, 0, 0],
      [0, 5, 0],
    ]
    expect(hopLine(dna(months))).toBe('DeFi, then majors, then DeFi, then majors')
  })
})
