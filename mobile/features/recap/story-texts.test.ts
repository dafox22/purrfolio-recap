import { describe, expect, it } from 'vitest'
import { diamondLine, dnaVoice, earlyTexts, gateText, holdChartTexts, holdVoice, loafLine, shortDay } from '@/features/recap/story-texts'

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

describe('the words of the longest hold', () => {
  it('a long hold with no sale seen does not say the token is still held', () => {
    const chart = holdChartTexts({ symbol: 'AAA', held: true }, 'Feb 1', 'Dec 14')
    expect(holdVoice(true)).toBe('your longest hold')
    expect(chart.end).toEqual(['Still', 'holding?'])
    expect(chart.label).toBe('The twelve months of 2026. Gold from Feb 1, the day you bought $AAA, to today: no full sale was seen.')
    expect(`${holdVoice(true)} ${chart.end.join(' ')} ${chart.label}`).not.toMatch(/let go|still held|you still hold/i)
  })

  it('a hold that was sold, or a short one, reads as before', () => {
    const chart = holdChartTexts({ symbol: 'AAA', held: false }, 'Feb 1', 'Mar 10')
    expect(holdVoice(false)).toBe('the longest you held on was')
    expect(chart.end).toEqual(['Sold', 'Mar 10'])
    expect(chart.label).toBe('The twelve months of 2026. Gold from Feb 1, the day you bought $AAA, to Mar 10, the day you sold it.')
  })
})

describe('the line under a Diamond Paw card', () => {
  it('names the token and the days, and never says "never let go"', () => {
    expect(diamondLine({ symbol: 'AAA', days: 316 })).toBe('you held $AAA for 316 days')
    expect(diamondLine({ symbol: null, days: 346 })).toBe('you held one token for 346 days')
    expect(diamondLine({ symbol: 'AAA', days: 316 })).not.toMatch(/let go/)
  })
})

describe('the text of "Not much data"', () => {
  // Noon on the phone's own calendar, so the day is the same in every time zone.
  const read = new Date(2026, 11, 14, 12).getTime()

  it('says what counts as a trade and up to which day the wallets were read', () => {
    expect(shortDay(read)).toBe('Dec 14')
    expect(gateText(read)).toBe('A recap needs 10 trades of $5+ on 5 days in 2026. Counted until Dec 14.\n\nAdd another wallet or try a real one.')
    expect(shortDay(new Date(2026, 0, 3, 12).getTime())).toBe('Jan 3')
  })

  it('a server that does not say the day: that sentence is left out', () => {
    for (const none of [null, undefined, Number.NaN, 0]) {
      expect(gateText(none)).toBe('A recap needs 10 trades of $5+ on 5 days in 2026.\n\nAdd another wallet or try a real one.')
    }
  })

  it('with the example wallet already on the list it is not offered again', () => {
    expect(gateText(read, false)).toBe('A recap needs 10 trades of $5+ on 5 days in 2026. Counted until Dec 14.\n\nAdd another wallet you used this year.')
  })

  it('without a Seeker Genesis Token it does not ask for another wallet (15 Dec)', () => {
    for (const example of [true, false]) expect(gateText(read, example, false)).not.toMatch(/Add another wallet/)
    expect(gateText(read, true, false)).toMatch(/Try a real one, or sign in with a wallet you used this year\.$/)
    expect(gateText(read, false, false)).toMatch(/\n\nSign in with a wallet you used this year\.$/)
  })
})
