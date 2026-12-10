// The goal in the user's own words ("Other" on the goal screen). It goes on the share image, so
// it is held to the same rules as the rest of the image: no amounts in digits, no percentages, no
// wallet addresses, no .sol or .skr names, no links. The filter does that by letting through only
// letters, spaces and a few marks:
//   no digits                   -> a number up to 99 that stands alone becomes a word
//                                  ("6 months" -> "six months"), any other digit is taken out
//   no dot, slash, colon, @, #  -> no names, no links, no handles
//   short words, letters only   -> no wallet address fits
// The same filter runs while typing, before the goal is stored and after it is read back, so
// text that did not come through the field is cleaned too.

export const OWN_MAX_WORDS = 6
export const OWN_MAX_CHARS = 48
export const OWN_MAX_WORD_CHARS = 16

// Latin letters with accents, the space, and $ ' ! ? , -
const ALLOWED = "A-Za-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u024F $'!?,-"
const BLOCKED = new RegExp(`[^${ALLOWED}]`)
const BLOCKED_ALL = new RegExp(`[^${ALLOWED}]`, 'g')

// A number that stands alone: after the start or a space, before the end, a space or a mark.
const ALONE = /(^| )(\d+)(?=$|[ !?,-])/g
// A number of one or two digits at the very end. While typing it may still grow.
const GROWING = /(^| )(\d{1,2})$/

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']

// 0 to 99 in words: "six", "forty", "twenty-one".
function numberWord(value: number): string {
  if (value < 20) return ONES[value]
  const ones = value % 10
  return ones === 0 ? TENS[Math.floor(value / 10)] : `${TENS[Math.floor(value / 10)]}-${ONES[ones]}`
}

// Numbers up to 99 that stand alone become words. Longer numbers are taken out whole.
const spell = (text: string) => text.replace(ALONE, (_match, before: string, digits: string) => (digits.length > 2 ? before : `${before}${numberWord(Number(digits))}`))

// Line breaks and tabs become spaces, a curly apostrophe becomes a plain one.
const plain = (text: string) => text.replace(/\s+/g, ' ').replace(/[‘’]/g, "'")

// True when the text holds something the filter takes out. The field then says why. A number
// that becomes a word is not taken out.
export const hasBlocked = (text: string) => BLOCKED.test(plain(text).replace(/(^| )\d{1,2}(?=$|[ !?,-])/g, '$1'))

export const ownWords = (text: string) => text.split(' ').filter(Boolean).length

// One line, single spaces, only the allowed characters, at most 6 words of at most 16 characters,
// at most 48 characters in all. Anything more is cut off. `typing`: the space after the last word
// stays, and a number at the very end stays in digits until it is done.
function clean(text: string, typing: boolean): string {
  if (typeof text !== 'string') return ''
  let source = plain(text)
  let growing = ''
  const end = typing ? GROWING.exec(source) : null
  if (end) {
    growing = end[2]
    source = source.slice(0, end.index + end[1].length)
  }
  const kept = spell(source).replace(BLOCKED_ALL, '').replace(/ +/g, ' ').replace(/^ /, '')
  const words = kept
    .split(' ')
    .filter(Boolean)
    .map((word) => word.slice(0, OWN_MAX_WORD_CHARS))
  if (growing) words.push(growing)
  // The space after the last word stays, so typing on does not grow the sixth word.
  const open = typing && (words.length > OWN_MAX_WORDS || (!growing && kept.endsWith(' ')))
  return `${words.slice(0, OWN_MAX_WORDS).join(' ')}${open && words.length > 0 ? ' ' : ''}`.slice(0, OWN_MAX_CHARS)
}

// The own goal while it is typed.
export const cleanOwn = (text: string) => clean(text, true)

// The own goal as it is stored and shown: no digit is left in it.
export const finalOwn = (text: string) => clean(text, false).trim()
