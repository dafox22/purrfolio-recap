import { describe, expect, it } from 'vitest'
import { fitSize, wordsOf } from './fit-words'

describe('wordsOf', () => {
  it('splits a line into the words it can wrap between', () => {
    expect(wordsOf('mostly infrastructure')).toEqual(['mostly', 'infrastructure'])
    expect(wordsOf('days holding $COPPERINU')).toEqual(['days', 'holding', '$COPPERINU'])
    expect(wordsOf('  ')).toEqual([])
  })
})

describe('fitSize', () => {
  it('keeps the size when the widest word fits', () => {
    expect(fitSize(44, 220, 180)).toBe(44)
    expect(fitSize(44, 220, 219)).toBe(44)
  })

  it('makes the font smaller when the widest word is wider than the line', () => {
    // "infrastructure" at 44 was about 250 wide on a 220 line.
    const size = fitSize(44, 220, 250)
    expect(size).toBe(38)
    expect((250 * size) / 44).toBeLessThan(220)
  })

  it('keeps the size before the word is measured', () => {
    expect(fitSize(44, 220, null)).toBe(44)
    expect(fitSize(44, 220, 0)).toBe(44)
  })
})
