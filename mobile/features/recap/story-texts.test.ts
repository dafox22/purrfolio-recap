import { describe, expect, it } from 'vitest'
import { earlyTexts } from '@/features/recap/story-texts'

describe('the words of "You were early"', () => {
  it('A, really early: the old words', () => {
    expect(earlyTexts({ kind: 'early', from: 500, to: 10_000 })).toEqual({ voice: 'you got in early on', warm: 'You saw it before the crowd did.', line: 'from 500 holders to 10,000', disc: true })
  })

  it('B, on the wave: no "early" and no "crowd", and the first number is "about"', () => {
    const texts = earlyTexts({ kind: 'wave', from: 6000, to: 90_000 })
    expect(texts).toEqual({ voice: 'you were there as it grew', warm: 'Not first, but not late either.', line: 'from about 6,000 holders to 90,000', disc: true })
    expect(`${texts.voice} ${texts.warm}`).not.toMatch(/early|crowd/)
  })

  it('C, had it before: only the holders of today, and no disc', () => {
    expect(earlyTexts({ kind: 'had', from: 230, to: 46_000 })).toEqual({ voice: 'you already had', warm: 'It found you before you bought it.', line: '46,000 holders today', disc: false })
  })

  it('a story from before the server named the situation reads as early', () => {
    expect(earlyTexts({ from: 3100, to: 41_000 }).voice).toBe('you got in early on')
  })
})
