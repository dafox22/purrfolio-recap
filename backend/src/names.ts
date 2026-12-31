// Names of Solana wallets for the web Recap (src/web-routes.ts): "name.sns" and "name.skr" to the
// address behind them. One question to the Solana node per name, nothing is written anywhere.
// Written by hand like src/solana.ts: no Solana library next to the fee payer's key. Checked
// against @bonfida/spl-name-service 4.0.1 and @solana-mobile/skr-domain (25 Dec 2026).
//
// ".sol" is not resolved. Since slot 452,825,395 (autumn 2026) the old .sol names answer as .sns
// only, and the new .sol names, on another registry, are not switched on yet. The new .sol of a
// label can belong to somebody else than its .sns, so the visitor is asked, never guessed for.
//
// A name this file is not sure about (held as an NFT, or with a record that points elsewhere) is
// refused with "unsure": a recap of the wrong wallet would be worse than asking for the address.

import { createHash } from 'node:crypto'
import { base58Decode } from './base58.ts'
import { base58Encode, type SolanaRpc } from './solana.ts'

const P = 2n ** 255n - 19n
const mod = (n: bigint) => ((n % P) + P) % P
function pow(base: bigint, exponent: bigint): bigint {
  let result = 1n
  let square = mod(base)
  for (let e = exponent; e > 0n; e >>= 1n) {
    if (e & 1n) result = mod(result * square)
    square = mod(square * square)
  }
  return result
}
const D = mod(-121665n * pow(121666n, P - 2n))

// Whether 32 bytes are a point of the Ed25519 curve, so an address a person can hold a key for.
export function isOnCurve(bytes: Uint8Array): boolean {
  let y = 0n
  for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(i === 31 ? bytes[i] & 0x7f : bytes[i])
  if (y >= P) return false
  const y2 = mod(y * y)
  // x^2 = (y^2 - 1) / (d y^2 + 1): a point when that is a square.
  const x2 = mod((y2 - 1n) * pow(D * y2 + 1n, P - 2n))
  if (x2 === 0n) return bytes[31] >> 7 === 0
  return pow(x2, (P - 1n) / 2n) === 1n
}

const sha256 = (...parts: (Uint8Array | string)[]) => {
  const hash = createHash('sha256')
  for (const part of parts) hash.update(part)
  return new Uint8Array(hash.digest())
}

// The address a program derives from seeds: the first one, from 255 down, that is off the curve.
export function programAddress(seeds: Uint8Array[], program: Uint8Array): Uint8Array {
  for (let bump = 255; bump >= 0; bump--) {
    const found = sha256(...seeds, Uint8Array.of(bump), program, 'ProgramDerivedAddress')
    if (!isOnCurve(found)) return found
  }
  throw new Error('no program address')
}

const NONE = new Uint8Array(32)
const SNS_PROGRAM = base58Decode('namesLPneVptA9Z5rqUDD9tMTWEJwofgaYwp8cawRkX')
const SNS_ROOT = base58Decode('58PwtjSDuFHuUkYjH9BYnnQKHfwo9reZhC2zMJv9JPkx')
const SNS_RECORDS = base58Decode('2pMnqHvei2N5oDcVGCRdZx48gqti199wr5CsyTTafsbo')
const SNS_TOKENIZER = base58Decode('nftD3vbNkNqfj2Sd3HZwbpw4BxxKWr4AjGb9X38JeZk')
const SKR_PROGRAM = base58Decode('ALTNSZ46uaAUU7XUV6awvdorLGqAsPwa9shm7h4uP2FK')
const SKR_PARENT = base58Decode('F3A8kuikEiu6k2399oSJ1PWfcJYDHqpwoQ2e8psSDNuF')

const snsAccount = (name: string, parent: Uint8Array, group: Uint8Array = NONE) => programAddress([sha256('SPL Name Service', name), group, parent], SNS_PROGRAM)

// The accounts one .sns name is read from: the name, its NFT record, its two kinds of SOL record.
export function snsAccounts(label: string): string[] {
  const name = snsAccount(label, SNS_ROOT)
  return [
    name,
    programAddress([Buffer.from('nft_record'), name], SNS_TOKENIZER),
    snsAccount('\x01SOL', name),
    snsAccount('\x02SOL', name, SNS_RECORDS),
  ].map(base58Encode)
}

export const skrAccount = (label: string) => base58Encode(programAddress([sha256('ALT Name Service', label), NONE, SKR_PARENT], SKR_PROGRAM))

export type NameAnswer = { ok: true; address: string; name: string } | { ok: false; reason: 'invalid' | 'unknown' | 'unsure' | 'sol'; suggest?: string }

// One label and one ending. Letters, digits, "-" and "_", and what other alphabets and emoji need;
// no spaces, dots or control characters. Refused too, because they look like another name: invisible
// characters, wide or composed forms of a letter, Latin letters mixed with those of any other
// alphabet, and the phonetic letters and the dotless i, which pass for plain Latin ones.
// A name written only in another alphabet can still look like a Latin one, so the page shows the
// address next to a name.
export function splitName(input: string): { label: string; ending: 'sns' | 'skr' | 'sol' } | null {
  const match = /^([^\s.\p{C}\\/@:<>"'&?#%]{1,63})\.(sns|skr|sol)$/u.exec(input.trim().toLowerCase())
  if (!match) return null
  const label = match[1]
  // An emoji may carry U+FE0F, the mark that asks for its colors.
  if (/\p{Default_Ignorable_Code_Point}/u.test(label.replace(/(?<=\p{Extended_Pictographic})\ufe0f/gu, ''))) return null
  if (label.normalize('NFKC') !== label) return null
  if (/\p{Script=Latin}/u.test(label) && /[^\P{L}\p{Script=Latin}]/u.test(label)) return null
  if (/[\u0131\u0250-\u02af]/u.test(label)) return null
  return { label, ending: match[2] as 'sns' | 'skr' | 'sol' }
}

const NAME_HEADER = 96
const SKR_HEADER = 200

// Throws only when the node did not answer.
export async function resolveName(rpc: Pick<SolanaRpc, 'accountsBase64'>, input: string, now = Date.now()): Promise<NameAnswer> {
  const parts = splitName(input)
  if (!parts) return { ok: false, reason: 'invalid' }
  const { label, ending } = parts
  if (ending === 'skr') {
    const [account] = await rpc.accountsBase64([skrAccount(label)])
    if (!account || account.owner !== base58Encode(SKR_PROGRAM) || account.data.length < SKR_HEADER) return { ok: false, reason: 'unknown' }
    const data = Buffer.from(account.data)
    if (!data.subarray(8, 40).equals(SKR_PARENT)) return { ok: false, reason: 'unknown' }
    const expires = data.readBigUInt64LE(104)
    if (expires !== 0n && expires < BigInt(Math.floor(now / 1000))) return { ok: false, reason: 'unknown' }
    return holder(data.subarray(40, 72), `${label}.skr`)
  }

  const [name, nft, record1, record2] = await rpc.accountsBase64(snsAccounts(label))
  if (!name || name.owner !== base58Encode(SNS_PROGRAM) || name.data.length < NAME_HEADER) return { ok: false, reason: 'unknown' }
  const data = Buffer.from(name.data)
  if (!data.subarray(0, 32).equals(SNS_ROOT)) return { ok: false, reason: 'unknown' }
  if (ending === 'sol') return { ok: false, reason: 'sol', suggest: `${label}.sns` }
  const owner = data.subarray(32, 64)
  // Tag 2: the name is held as an NFT now, so its owner here is not the person.
  if (nft && nft.data[0] === 2) return { ok: false, reason: 'unsure' }
  // A SOL record can send the name to another wallet than its owner's.
  const target1 = record1 && Buffer.from(record1.data).subarray(NAME_HEADER, NAME_HEADER + 32)
  const target2 = record2 && Buffer.from(record2.data).subarray(-32)
  for (const target of [target1, target2]) if (target && !target.equals(owner)) return { ok: false, reason: 'unsure' }
  return holder(owner, `${label}.sns`)
}

// An owner without a key is a program (an escrow, a wrapped name), not a person's wallet.
function holder(owner: Uint8Array, name: string): NameAnswer {
  return isOnCurve(owner) ? { ok: true, address: base58Encode(owner), name } : { ok: false, reason: 'unsure' }
}
