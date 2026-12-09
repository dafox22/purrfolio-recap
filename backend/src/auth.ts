// Sign In With Solana, server side.
// 1. The app asks for a nonce. 2. The wallet signs a sign in message that carries the nonce.
// 3. The server checks the signature, the domain and the nonce, then hands out a session token.
// The signature proves the wallet belongs to the person who signs in. Nothing is sent on chain.

import { MemoryStore, type Store } from './store.ts'
import { createHmac, createPublicKey, randomBytes, timingSafeEqual, verify } from 'node:crypto'
import { base58Decode, isSolanaAddress } from './base58.ts'

const NONCE_TTL_MS = 5 * 60 * 1000
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000
// DER prefix of an Ed25519 public key in SPKI form; the 32 key bytes follow.
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex')

export interface SignInFields {
  domain: string
  address: string
  nonce: string | null
  issuedAt: string | null
  uri: string | null
  chainId: string | null
}

export type VerifyResult = { ok: true; address: string; token: string; expiresAt: number } | { ok: false; reason: string }

export function parseSignInMessage(text: string): SignInFields | null {
  const lines = text.split('\n')
  const header = /^(.+) wants you to sign in with your Solana account:$/.exec(lines[0] ?? '')
  const address = (lines[1] ?? '').trim()
  if (!header || !isSolanaAddress(address)) return null
  const field = (name: string) => {
    const line = lines.find((item) => item.startsWith(`${name}: `))
    return line ? line.slice(name.length + 2).trim() : null
  }
  return {
    domain: header[1],
    address,
    nonce: field('Nonce'),
    issuedAt: field('Issued At'),
    uri: field('URI'),
    chainId: field('Chain ID'),
  }
}

export function verifySignature(address: string, message: Uint8Array, signature: Uint8Array): boolean {
  try {
    const publicKey = createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, base58Decode(address)]),
      format: 'der',
      type: 'spki',
    })
    return verify(null, message, publicKey, signature)
  } catch {
    return false
  }
}

export class Auth {
  private store: Store
  private secret: Buffer
  private domain: string
  private now: () => number

  constructor(options: { domain: string; secret: string; store?: Store; now?: () => number }) {
    this.store = options.store ?? new MemoryStore(options.now)
    this.domain = options.domain
    this.secret = Buffer.from(options.secret)
    this.now = options.now ?? Date.now
  }

  // The values the app passes to the wallet's sign in call.
  async createChallenge() {
    const now = this.now()
    const nonce = randomBytes(16).toString('hex')
    await this.store.setMany([[`nonce:${nonce}`, true]], NONCE_TTL_MS)
    return {
      domain: this.domain,
      uri: `https://${this.domain}`,
      statement: 'Sign in to Purrfolio Recap to show this wallet is yours. This costs nothing and sends no transaction.',
      nonce,
      issuedAt: new Date(now).toISOString(),
    }
  }

  async verifySignIn(input: { address: string; signedMessage: Uint8Array; signature: Uint8Array }): Promise<VerifyResult> {
    const fields = parseSignInMessage(Buffer.from(input.signedMessage).toString('utf8'))
    if (!fields) return { ok: false, reason: 'not a sign in message' }
    if (fields.address !== input.address) return { ok: false, reason: 'address does not match the message' }
    if (fields.domain !== this.domain) return { ok: false, reason: 'wrong domain' }
    if (!fields.nonce) return { ok: false, reason: 'no nonce' }
    if (!verifySignature(input.address, input.signedMessage, input.signature)) {
      return { ok: false, reason: 'bad signature' }
    }
    // A nonce works once: taking it removes it.
    if (!(await this.store.take(`nonce:${fields.nonce}`))) return { ok: false, reason: 'nonce unknown or expired' }
    const expiresAt = this.now() + SESSION_TTL_MS
    return { ok: true, address: input.address, token: this.sign(input.address, expiresAt), expiresAt }
  }

  // Returns the signed in wallet address, or null when the token is missing, forged or expired.
  readSession(token: string | undefined | null): string | null {
    if (!token) return null
    const [address, expiresText, mac] = token.split('.')
    if (!address || !expiresText || !mac) return null
    const expected = this.mac(`${address}.${expiresText}`)
    const given = Buffer.from(mac, 'base64url')
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
    if (Number(expiresText) < this.now()) return null
    return address
  }

  private sign(address: string, expiresAt: number): string {
    const body = `${address}.${expiresAt}`
    return `${body}.${this.mac(body).toString('base64url')}`
  }

  private mac(body: string): Buffer {
    return createHmac('sha256', this.secret).update(body).digest()
  }
}
