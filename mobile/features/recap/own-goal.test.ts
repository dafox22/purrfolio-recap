import { describe, expect, it } from 'vitest'
import { cleanOwn, finalOwn, hasBlocked, OWN_MAX_CHARS, ownWords } from '@/features/recap/own-goal'

// The own goal goes on the share image, so nothing the image must not carry may pass the filter.
describe('own goal filter', () => {
  it.each([
    ['Stop buying the top', 'Stop buying the top'],
    ['Stake more $SKR', 'Stake more $SKR'],
    ["Don’t chase café pumps", "Don't chase café pumps"],
    ['   leading   spaces  ', 'leading spaces'],
  ])('keeps plain words: %j', (input, want) => {
    expect(finalOwn(input)).toBe(want)
  })

  it.each([
    ['Hold 6 months', 'Hold six months'],
    ['Only 2 trades a week', 'Only two trades a week'],
    ['21 calm days', 'twenty-one calm days'],
    ['Wait 90 days, then 10 more', 'Wait ninety days, then ten more'],
    ['Zero is 0', 'Zero is zero'],
    ['A 6-month hold', 'A six-month hold'],
    ['Top 07', 'Top seven'],
  ])('turns a number up to 99 into a word: %j', (input, want) => {
    expect(finalOwn(input)).toBe(want)
  })

  it.each([
    ['Make 5000 USD', 'Make USD'],
    ['Earn 50% more', 'Earn more'],
    ['Turn 1.5 SOL into 10x', 'Turn SOL into x'],
    ['Make $50 fast', 'Make $ fast'],
    ['12345 67890', ''],
    ['Hold 100 days', 'Hold days'],
  ])('takes out longer numbers, and digits next to letters or signs: %j', (input, want) => {
    expect(finalOwn(input)).toBe(want)
  })

  it('never leaves a digit in the stored goal', () => {
    for (const input of ['6', 'Hold 6', '99 99 99 99 99 99 99', 'a1b2c3', '1 2 3 4 5 6 7 8', '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU']) {
      expect(finalOwn(input)).not.toMatch(/\d/)
    }
  })

  it('keeps a number in digits while it is typed, until it is done', () => {
    expect(cleanOwn('Hold 6')).toBe('Hold 6')
    expect(cleanOwn('Hold 60')).toBe('Hold 60')
    expect(cleanOwn('Hold 60 ')).toBe('Hold sixty ')
    expect(cleanOwn('Hold 600')).toBe('Hold ')
    expect(cleanOwn('6')).toBe('6')
    expect(cleanOwn('a b c d e f 6')).toBe('a b c d e f ')
  })

  it.each([
    ['Send to foxy.sol', 'Send to foxysol'],
    ['Visit https://bad.example/x?y=1', 'Visit httpsbadexamplex'],
    ['Follow @someone #alpha', 'Follow someone alpha'],
    // A wallet address: the digits go, the rest is cut to one short word.
    ['7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU', 'xKXtgCWdTXJSDpbD'],
  ])('takes out names, links, handles and addresses: %j', (input, want) => {
    expect(finalOwn(input)).toBe(want)
  })

  it.each([
    ['Hold​ on‮ tight', 'Hold on tight'],
    ['Line one\nline two\ttab', 'Line one line two tab'],
    ['No more \u{1F680} moons', 'No more moons'],
    ['<b>Bold</b> {x}', 'bBoldb x'],
  ])('takes out hidden characters, line breaks, emoji and markup: %j', (input, want) => {
    expect(finalOwn(input)).toBe(want)
  })

  it('cuts off after 6 words, 16 characters a word and 48 characters in all', () => {
    expect(finalOwn('one two three four five six seven eight')).toBe('one two three four five six')
    expect(finalOwn('abcdefghijklmnopqrstuvwxyz ok')).toBe('abcdefghijklmnop ok')
    const long = finalOwn('abcdefghijklmnop '.repeat(6))
    expect(long.length).toBeLessThanOrEqual(OWN_MAX_CHARS)
    expect(ownWords(long)).toBe(3)
  })

  it('keeps the space after a word while typing, and never opens a seventh word', () => {
    expect(cleanOwn('Stop ')).toBe('Stop ')
    expect(cleanOwn('a b c d e f ')).toBe('a b c d e f ')
    expect(cleanOwn('a b c d e f g')).toBe('a b c d e f ')
    expect(cleanOwn(' ')).toBe('')
  })

  it('changes nothing when it runs twice', () => {
    for (const input of ['Make 5000 USD', 'Send to foxy.sol', 'one two three four five six seven', 'Stake more $SKR', 'Hold 6 months', '99 99 99 99 99 99 99']) {
      expect(finalOwn(finalOwn(input))).toBe(finalOwn(input))
    }
  })

  it('gives an empty goal for anything that is not text', () => {
    expect(finalOwn(undefined as unknown as string)).toBe('')
    expect(finalOwn(12345 as unknown as string)).toBe('')
  })

  it('says when something was taken out', () => {
    expect(hasBlocked('Fewer memecoins')).toBe(false)
    expect(hasBlocked('Line\nbreak')).toBe(false)
    expect(hasBlocked('Make 5 SOL')).toBe(false)
    expect(hasBlocked('Hold 60')).toBe(false)
    expect(hasBlocked('Make 500 SOL')).toBe(true)
    expect(hasBlocked('Up 10x')).toBe(true)
    expect(hasBlocked('foxy.sol')).toBe(true)
  })
})
