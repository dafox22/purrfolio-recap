import { describe, expect, it } from 'vitest'
import { goalsFor } from '@/features/recap/goal'

const ids = (topGroup: string | null, picked: Parameters<typeof goalsFor>[1] = null) =>
  goalsFor(topGroup, picked).map((goal) => goal.id)

describe('the goals offered for a story', () => {
  it('a year mostly in DeFi is not told to try DeFi', () => {
    expect(ids('defi')).toEqual(['skr', 'memes', 'night', 'stake', 'other'])
  })

  it('every other year gets all six', () => {
    expect(ids('memes')).toEqual(['skr', 'memes', 'defi', 'night', 'stake', 'other'])
    expect(ids(null)).toEqual(['skr', 'memes', 'defi', 'night', 'stake', 'other'])
  })

  it('"Try DeFi" picked before stays', () => {
    expect(ids('defi', 'defi')).toContain('defi')
  })
})
