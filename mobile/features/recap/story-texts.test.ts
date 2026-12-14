import { describe, expect, it } from 'vitest'
import { dnaVoice, earlyTexts, loafLine } from '@/features/recap/story-texts'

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

describe('the gold line of the DNA', () => {
  const dna = (top: number, total: number, mixed = false) => ({ mixed, total, groups: [{ group: 'ai' as const, trades: top }] })

  it('half of the trades or more: "most"', () => {
    expect(dnaVoice(dna(50, 100), null)).toBe('most of your trades went to')
    expect(dnaVoice(dna(86, 100), null)).toBe('most of your trades went to')
  })

  it('35 to 49 percent: the biggest group, never "most"', () => {
    expect(dnaVoice(dna(38, 100), null)).toBe('your biggest group was')
    expect(dnaVoice(dna(38, 100), null)).not.toMatch(/most/)
    expect(dnaVoice(dna(499, 1000), null)).toBe('your biggest group was')
  })

  it('mixed, and a year with eras, read as before', () => {
    expect(dnaVoice(dna(30, 100, true), 'memes until May, AI from June')).toBe('you tried a bit of everything')
    expect(dnaVoice(dna(38, 100), 'memes until May, AI from June')).toBe('memes until May, AI from June')
  })
})

describe('the line under a Loaf card', () => {
  it('follows the active days', () => {
    expect(loafLine(74)).toBe('a calm year, loaves know how to wait')
    expect(loafLine(75)).toBe('no single habit ruled your year')
    expect(loafLine(200)).toBe('no single habit ruled your year')
    expect(loafLine(201)).toBe('always around, never one habit')
  })

  it('a Loaf with 202 active days is not called calm', () => {
    expect(loafLine(202)).not.toMatch(/calm/)
  })

  it('without the days it claims nothing', () => {
    expect(loafLine(undefined)).toBe('no single habit ruled your year')
  })
})
