// What a visitor can type into the field. The server checks all of it again.

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

// A Solana address: base58 text of exactly 32 bytes.
export function isAddress(text) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(text)) return false
  let value = 0n
  for (const letter of text) value = value * 58n + BigInt(ALPHABET.indexOf(letter))
  let bytes = 0
  for (; value > 0n; value >>= 8n) bytes += 1
  return bytes + text.match(/^1*/)[0].length === 32
}

// A wallet out of what was pasted: an address, a name, or a link of an explorer with one in it.
// Null means nothing we can read; the page says why with `wrong`.
export function readWallet(input) {
  const text = input.trim().replace(/^@/, '')
  if (isAddress(text)) return { address: text }
  if (/^https?:\/\//i.test(text)) {
    const found = text.split(/[/?#&=]/).filter(isAddress)
    return found.length === 1 ? { address: found[0] } : null
  }
  const name = text.toLowerCase()
  return /^[^\s./]{1,63}(\.[^\s./]{1,63})?\.(skr|sns|sol)$/.test(name) ? { name } : null
}

// Two or more wallets or names in one paste. The field drops line breaks, so addresses from a list
// arrive as one long word.
function isMany(text) {
  const parts = text.split(/[\s,;|/?#&=]+/).filter((part) => isAddress(part) || /^[^.]+\.(skr|sns|sol)$/i.test(part))
  return parts.length > 1 || /^[1-9A-HJ-NP-Za-km-z]{64,}$/.test(text)
}

export function wrong(input) {
  const text = input.trim()
  if (!text) return 'Paste a wallet address or a name first.'
  if (isMany(text)) return 'One wallet at a time. Paste just one address or name.'
  if (/^0x[0-9a-f]{40}$/i.test(text)) return 'This is an Ethereum style address. The Recap reads Solana wallets.'
  if (/^[^\s.]+\.[^\s.]+$/.test(text)) return 'We can read names that end in .skr or .sns.'
  if (/^[a-z0-9_-]{1,31}$/i.test(text)) return 'This is too short for a Solana address. For a name, add .skr or .sns at the end.'
  if (/^[1-9A-Za-z]{30,50}$/.test(text)) return 'This is not a Solana address. A letter may be missing or wrong.'
  return 'This does not look like a Solana address or a name.'
}

export const shortAddress = (address) => `${address.slice(0, 4)}…${address.slice(-4)}`
