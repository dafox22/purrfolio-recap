// Base58 (Bitcoin alphabet), as used by Solana addresses.

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const INDEX = new Map([...ALPHABET].map((char, index) => [char, index]))

export function base58Decode(text: string): Uint8Array {
  if (text.length === 0) return new Uint8Array()
  const bytes: number[] = [0]
  for (const char of text) {
    const value = INDEX.get(char)
    if (value === undefined) throw new Error('not base58')
    let carry = value
    for (let i = 0; i < bytes.length; i++) {
      carry += bytes[i] * 58
      bytes[i] = carry & 0xff
      carry >>= 8
    }
    while (carry > 0) {
      bytes.push(carry & 0xff)
      carry >>= 8
    }
  }
  for (const char of text) {
    if (char !== '1') break
    bytes.push(0)
  }
  return new Uint8Array(bytes.reverse())
}

// A Solana address is a 32 byte public key written in base58.
export function isSolanaAddress(text: string): boolean {
  if (text.length < 32 || text.length > 44) return false
  try {
    return base58Decode(text).length === 32
  } catch {
    return false
  }
}
