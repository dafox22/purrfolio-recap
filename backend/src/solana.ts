// The little of Solana the backend needs to seal a goal onchain (src/seal.ts): one transaction
// with one Memo instruction, signed by our fee payer, and three questions to an RPC node.
// Written by hand on node:crypto, with no Solana library: less code from outside next to the
// one private key this backend holds.
//
// The transaction (legacy format):
//   signatures: [fee payer, wallet]     the wallet's place is empty, the wallet fills it
//   accounts:   [fee payer (signs, pays), wallet (signs, read only), Memo program]
//   instruction: Memo program, account [wallet], data = the memo text
// Nothing else can be in it: no transfer, no token, no approval. The fee payer signs these exact
// bytes, so a change of one byte makes its signature worthless.

import { createPrivateKey, createPublicKey, sign, type KeyObject } from 'node:crypto'
import { base58Decode } from './base58.ts'

// The Memo program (version 2). It checks that every account passed to it signed.
export const MEMO_PROGRAM = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'
// Two signatures at 5,000 lamports each: what one sealed goal costs the fee payer.
export const SEAL_FEE_LAMPORTS = 10_000

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
// DER prefix of an Ed25519 private key in PKCS8 form; the 32 byte seed follows.
const ED25519_PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex')

export function base58Encode(bytes: Uint8Array): string {
  const digits: number[] = []
  for (const byte of bytes) {
    let carry = byte
    for (let i = 0; i < digits.length; i++) {
      carry += digits[i] << 8
      digits[i] = carry % 58
      carry = Math.floor(carry / 58)
    }
    while (carry > 0) {
      digits.push(carry % 58)
      carry = Math.floor(carry / 58)
    }
  }
  let text = ''
  for (const byte of bytes) {
    if (byte !== 0) break
    text += '1'
  }
  for (let i = digits.length - 1; i >= 0; i--) text += ALPHABET[digits[i]]
  return text
}

// Solana's short length: 7 bits per byte, the high bit says that more follows.
function compact(length: number): number[] {
  const bytes: number[] = []
  let rest = length
  for (;;) {
    const low = rest & 0x7f
    rest >>= 7
    if (rest === 0) {
      bytes.push(low)
      return bytes
    }
    bytes.push(low | 0x80)
  }
}

function key32(address: string, what: string): Uint8Array {
  let bytes: Uint8Array
  try {
    bytes = base58Decode(address)
  } catch {
    throw new Error(`${what} is not base58`)
  }
  if (bytes.length !== 32) throw new Error(`${what} is not 32 bytes`)
  return bytes
}

// The bytes that get signed: a legacy message with the one Memo instruction.
export function memoMessage(input: { feePayer: string; signer: string; blockhash: string; memo: string }): Uint8Array {
  if (input.feePayer === input.signer) throw new Error('the fee payer cannot seal its own goal')
  const data = Buffer.from(input.memo, 'utf8')
  // The Memo program takes up to 566 bytes. Ours is far under that.
  if (data.length === 0 || data.length > 400) throw new Error('memo length')
  return Uint8Array.from([
    // Two accounts sign. One of them is read only (the wallet). One account that does not sign
    // is read only (the program).
    2,
    1,
    1,
    ...compact(3),
    ...key32(input.feePayer, 'fee payer'),
    ...key32(input.signer, 'signer'),
    ...key32(MEMO_PROGRAM, 'memo program'),
    ...key32(input.blockhash, 'blockhash'),
    ...compact(1),
    // The program is account 2, its one account is account 1 (the wallet), then the text.
    2,
    ...compact(1),
    1,
    ...compact(data.length),
    ...data,
  ])
}

// Our own wallet that pays the fee. It holds a little SOL and nothing else, and it is used for
// nothing else. The key comes from an environment variable and never leaves this object: it is
// not logged, not returned and not part of any error text.
export class FeePayer {
  readonly address: string
  private key: KeyObject

  // `secret`: the 64 bytes of a Solana keypair as a JSON array (a solana-keygen file) or in
  // base58 (a wallet export), or the 32 byte seed in base58.
  constructor(secret: string) {
    let bytes: Uint8Array
    try {
      const text = secret.trim()
      bytes = text.startsWith('[') ? Uint8Array.from(JSON.parse(text) as number[]) : base58Decode(text)
    } catch {
      throw new Error('the fee payer key cannot be read')
    }
    if (bytes.length !== 64 && bytes.length !== 32) throw new Error('the fee payer key has the wrong length')
    try {
      this.key = createPrivateKey({ key: Buffer.concat([ED25519_PKCS8_PREFIX, bytes.subarray(0, 32)]), format: 'der', type: 'pkcs8' })
    } catch {
      throw new Error('the fee payer key cannot be read')
    }
    const publicKey = createPublicKey(this.key).export({ format: 'der', type: 'spki' }).subarray(-32)
    // A keypair carries its public key in the second half: it must be the one of the seed.
    if (bytes.length === 64 && !Buffer.from(bytes.subarray(32)).equals(publicKey)) throw new Error('the fee payer key does not match its public key')
    this.address = base58Encode(publicKey)
  }

  // Builds the memo transaction for a wallet and signs it as the fee payer. This is the only
  // thing the key ever signs: there is no way to hand this object bytes from outside.
  // `signature` is the first signature of the transaction, which is the name it has on chain.
  memoTransaction(input: { signer: string; blockhash: string; memo: string }): { transaction: Uint8Array; signature: string } {
    const message = memoMessage({ feePayer: this.address, ...input })
    const signature = sign(null, message, this.key)
    const transaction = Uint8Array.from([...compact(2), ...signature, ...new Uint8Array(64), ...message])
    return { transaction, signature: base58Encode(signature) }
  }
}

export type SignatureState = 'landed' | 'failed' | 'unknown'

interface RpcOptions {
  url: string
  fetchFn?: typeof fetch
  timeoutMs?: number
}

// The questions the backend asks a Solana RPC node: three for the seal, two for the Seeker
// Genesis Token at sign in (src/seeker.ts). Coingecko stays the only source of market data.
export class SolanaRpc {
  private url: string
  private fetchFn: typeof fetch
  private timeoutMs: number

  constructor(options: RpcOptions) {
    this.url = options.url
    this.fetchFn = options.fetchFn ?? fetch
    this.timeoutMs = options.timeoutMs ?? 8000
  }

  private async call<T>(method: string, params: unknown[]): Promise<T> {
    let response: Response
    try {
      response = await this.fetchFn(this.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: AbortSignal.timeout(this.timeoutMs),
      })
    } catch {
      // A network error or the timeout. Its text is dropped: it may name the node's address, and
      // the address of a paid node (Helius) carries its API key.
      throw new Error(`solana rpc: ${method} did not answer`)
    }
    // The answer of the node is not put into the error: it may hold anything.
    if (!response.ok) throw new Error(`solana rpc: ${method} answered ${response.status}`)
    const body = (await response.json()) as { result?: T; error?: unknown }
    if (body.error !== undefined || body.result === undefined) throw new Error(`solana rpc: ${method} failed`)
    return body.result
  }

  async latestBlockhash(): Promise<{ blockhash: string; lastValidBlockHeight: number }> {
    const result = await this.call<{ value: { blockhash: string; lastValidBlockHeight: number } }>('getLatestBlockhash', [{ commitment: 'confirmed' }])
    const { blockhash, lastValidBlockHeight } = result.value ?? {}
    if (typeof blockhash !== 'string' || !Number.isSafeInteger(lastValidBlockHeight)) throw new Error('solana rpc: getLatestBlockhash gave no blockhash')
    return { blockhash, lastValidBlockHeight }
  }

  async blockHeight(): Promise<number> {
    const height = await this.call<number>('getBlockHeight', [{ commitment: 'confirmed' }])
    if (!Number.isSafeInteger(height)) throw new Error('solana rpc: getBlockHeight gave no height')
    return height
  }

  async balance(address: string): Promise<number> {
    const result = await this.call<{ value: number }>('getBalance', [address, { commitment: 'confirmed' }])
    if (!Number.isSafeInteger(result.value)) throw new Error('solana rpc: getBalance gave no balance')
    return result.value
  }

  // The token accounts of a wallet under one token program, parsed by the node.
  async tokenAccountsByOwner(owner: string, programId: string): Promise<unknown[]> {
    const result = await this.call<{ value: unknown[] }>('getTokenAccountsByOwner', [owner, { programId }, { commitment: 'confirmed', encoding: 'jsonParsed' }])
    if (!Array.isArray(result.value)) throw new Error('solana rpc: getTokenAccountsByOwner gave no list')
    return result.value
  }

  // Accounts by address, at most 100: their owner program and their bytes. Null where none is.
  async accountsBase64(addresses: string[]): Promise<({ owner: string; data: Uint8Array } | null)[]> {
    const result = await this.call<{ value: unknown[] }>('getMultipleAccounts', [addresses, { commitment: 'confirmed', encoding: 'base64' }])
    if (!Array.isArray(result.value) || result.value.length !== addresses.length) throw new Error('solana rpc: getMultipleAccounts gave no list')
    return result.value.map((item) => {
      if (item === null) return null
      const account = item as { owner?: unknown; data?: unknown }
      if (typeof account.owner !== 'string' || !Array.isArray(account.data) || typeof account.data[0] !== 'string') throw new Error('solana rpc: an account came in an unknown shape')
      return { owner: account.owner, data: Buffer.from(account.data[0], 'base64') }
    })
  }

  // landed: the cluster confirmed the transaction and it ran without an error.
  async signatureState(signature: string): Promise<SignatureState> {
    const result = await this.call<{ value: ({ err: unknown; confirmationStatus?: string } | null)[] }>('getSignatureStatuses', [[signature], { searchTransactionHistory: true }])
    const status = result.value?.[0]
    if (!status) return 'unknown'
    if (status.err !== null && status.err !== undefined) return 'failed'
    return status.confirmationStatus === 'confirmed' || status.confirmationStatus === 'finalized' ? 'landed' : 'unknown'
  }
}
