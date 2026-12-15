// Does a wallet hold a Seeker Genesis Token (SGT)? One SGT is minted for each Seeker phone, so
// holding one is a sign of a real Seeker owner (Foxy, 15 Dec: with it a wallet may add ten other
// wallets, without it none). Asked at sign in; the answer goes into the signed session token and
// never into the database.
//
// The rule is the one of Solana Mobile's own package @solana-mobile/skr-genesis-token (src/
// constants.ts, decode.ts, get-seeker-genesis-tokens.ts, read 13 Dec), written out here on plain
// RPC, as the rest of this backend's Solana code is (src/solana.ts):
// 1. getTokenAccountsByOwner, Token-2022 program, jsonParsed: the mints of accounts that hold
//    more than 0 (an SGT sent away leaves an empty account behind). Frozen accounts count.
// 2. getMultipleAccounts of those mints, base64: a mint owned by Token-2022 is an SGT when both
//    its TokenGroupMember group and its MetadataPointer metadata address are the SGT group mint.
// An RPC failure throws: it is never read as "no SGT" by this function. The caller decides.
//
// The node is Helius (SOLANA_MAINNET_RPC_URL, named on the privacy page as the Solana node
// provider); the public mainnet node is only the fallback when that variable is empty. The node
// sees the address of the signed in wallet, nothing else of ours. Its address carries the API key,
// so it is never logged: errors here name the method and the status only (src/solana.ts).

import { base58Decode } from './base58.ts'
import type { SolanaRpc } from './solana.ts'

export const SGT_GROUP_ADDRESS = 'GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te'
export const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'

// Token-2022 mint layout: the base mint padded to 165 bytes, one byte of account type (1 = mint),
// then extensions as type (u16), length (u16), data.
const ACCOUNT_TYPE_OFFSET = 165
const MINT_ACCOUNT_TYPE = 1
const METADATA_POINTER = { type: 18, length: 64 }
const TOKEN_GROUP_MEMBER = { type: 23, length: 72 }
// getMultipleAccounts takes at most 100 addresses.
const BATCH = 100

const group = Buffer.from(base58Decode(SGT_GROUP_ADDRESS))

// True when the bytes of a Token-2022 mint are those of an SGT.
export function isGenesisMint(data: Uint8Array): boolean {
  const bytes = Buffer.from(data)
  if (bytes.length <= ACCOUNT_TYPE_OFFSET || bytes[ACCOUNT_TYPE_OFFSET] !== MINT_ACCOUNT_TYPE) return false
  let member = false
  let pointer = false
  let offset = ACCOUNT_TYPE_OFFSET + 1
  while (offset + 4 <= bytes.length) {
    const type = bytes.readUInt16LE(offset)
    const length = bytes.readUInt16LE(offset + 2)
    const start = offset + 4
    if (start + length > bytes.length) break
    // Both fields sit 32 bytes into their extension: after the mint (member) or the authority (pointer).
    if (type === TOKEN_GROUP_MEMBER.type && length === TOKEN_GROUP_MEMBER.length) member = bytes.subarray(start + 32, start + 64).equals(group)
    if (type === METADATA_POINTER.type && length === METADATA_POINTER.length) pointer = bytes.subarray(start + 32, start + 64).equals(group)
    offset = start + length
  }
  return member && pointer
}

// The whole check, both questions and every batch, gets this long. Helius answers each question in
// well under a second; past this the check fails, which means "not known" (a sign in is never
// held up longer; the app and the recap ask again, routes.ts).
export const SEEKER_CHECK_MS = 3_000

export async function checkGenesisToken(rpc: SolanaRpc, wallet: string, deadlineMs = SEEKER_CHECK_MS): Promise<boolean> {
  const work = holdsGenesisToken(rpc, wallet)
  // The check may still end after the deadline: its answer or error is then dropped.
  work.catch(() => {})
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('solana rpc: no answer in time')), deadlineMs)
  })
  try {
    return await Promise.race([work, late])
  } finally {
    clearTimeout(timer)
  }
}

export async function holdsGenesisToken(rpc: SolanaRpc, wallet: string): Promise<boolean> {
  const accounts = await rpc.tokenAccountsByOwner(wallet, TOKEN_2022_PROGRAM)
  const mints = new Set<string>()
  for (const account of accounts) {
    const info = (account as { account?: { data?: { parsed?: { info?: { mint?: unknown; tokenAmount?: { amount?: unknown } } } } } })?.account?.data?.parsed?.info
    if (typeof info?.mint !== 'string' || typeof info.tokenAmount?.amount !== 'string') throw new Error('solana rpc: a token account came in an unknown shape')
    if (info.tokenAmount.amount !== '0') mints.add(info.mint)
  }
  const list = [...mints]
  for (let i = 0; i < list.length; i += BATCH) {
    const found = await rpc.accountsBase64(list.slice(i, i + BATCH))
    for (const mint of found) if (mint && mint.owner === TOKEN_2022_PROGRAM && isGenesisMint(mint.data)) return true
  }
  return false
}
