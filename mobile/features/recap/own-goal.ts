// The goal in the user's own words ("Other" on the goal screen). It goes on the share image, so
// it is held to the same rules as the rest of the image: no amounts, no percentages, no wallet
// addresses, no .sol or .skr names, no links. The filter does that by letting through only
// letters, spaces and a few marks:
//   no digits                   -> no amounts, no percentages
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

// Line breaks and tabs become spaces, a curly apostrophe becomes a plain one.
const plain = (text: string) => text.replace(/\s+/g, ' ').replace(/[‘’]/g, "'")

// True when the text holds something the filter takes out. The field then says why.
export const hasBlocked = (text: string) => BLOCKED.test(plain(text))

export const ownWords = (text: string) => text.split(' ').filter(Boolean).length

// The own goal while it is typed: one line, single spaces, only the allowed characters, at most
// 6 words of at most 16 characters, at most 48 characters in all. Anything more is cut off.
export function cleanOwn(text: string): string {
  if (typeof text !== 'string') return ''
  const kept = plain(text).replace(BLOCKED_ALL, '').replace(/ +/g, ' ').replace(/^ /, '')
  const words = kept
    .split(' ')
    .filter(Boolean)
    .map((word) => word.slice(0, OWN_MAX_WORD_CHARS))
  // The space after the last word stays, so typing on does not grow the sixth word.
  const open = kept.endsWith(' ') || words.length > OWN_MAX_WORDS
  return `${words.slice(0, OWN_MAX_WORDS).join(' ')}${open && words.length > 0 ? ' ' : ''}`.slice(0, OWN_MAX_CHARS)
}

// The own goal as it is stored and shown.
export const finalOwn = (text: string) => cleanOwn(text).trim()
