// Sign In With Solana, server side.
// 1. The app asks for a nonce. 2. The wallet signs a sign in message that carries the nonce.
// 3. The server checks the signature, the domain and the nonce, then hands out a session token.
// The signature proves the wallet belongs to the person who signs in. Nothing is sent on chain.
//
// The nonce is signed by the server and carries its own expiry (Foxy, 13 Dec), so asking for one
// writes nothing: anyone may ask, and before this every ask was a row in the database. Only a
// sign in with a good signature writes, once, that its nonce is used: a nonce works once.

import { MemoryStore, type Store } from './store.ts'
import { createHmac, createPublicKey, randomBytes, timingSafeEqual, verify } from 'node:crypto'
import { base58Decode, isSolanaAddress } from './base58.ts'

// The hosts a sign in message may name, the only list of them. The first is what a challenge asked
// without a host gets: builds 1 to 3 of the app ask so and show the wallet purrfolioapp.com. From
// build 4 the app names recap.purrfolioapp.com, the host its wallet identity shows, because the
// dApp Store refused a sign in that showed the website of another app (14 Dec).
export const SIGN_IN_DOMAINS = ['purrfolioapp.com', 'recap.purrfolioapp.com'] as const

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

// seeker: whether the wallet holds a Seeker Genesis Token, null when the node could not say. The
// app shows how many wallets it may add with it (14 Dec); the server still decides on its own.
export type VerifyResult = { ok: true; address: string; token: string; expiresAt: number; seeker: boolean | null } | { ok: false; reason: string }

// A session: the signed in wallet, and whether it held a Seeker Genesis Token at sign in. null:
// not known (a token from before 13 Dec, or the RPC node did not answer at sign in).
export interface Session {
  address: string
  seeker: boolean | null
}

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
  private domains: readonly string[]
  private now: () => number
  private seeker?: (address: string) => Promise<boolean>

  // seeker: asks whether a wallet holds a Seeker Genesis Token (src/seeker.ts). Without it the
  // session says nothing about it.
  constructor(options: { domains?: readonly string[]; secret: string; store?: Store; now?: () => number; seeker?: (address: string) => Promise<boolean> }) {
    this.store = options.store ?? new MemoryStore(options.now)
    this.domains = options.domains ?? SIGN_IN_DOMAINS
    this.secret = Buffer.from(options.secret)
    this.now = options.now ?? Date.now
    this.seeker = options.seeker
  }

  // The values the app passes to the wallet's sign in call. host: the host the app shows the
  // wallet; one not in the list (or none) gets the first. The nonce is made for that host only.
  async createChallenge(host?: unknown) {
    const now = this.now()
    const domain = typeof host === 'string' && this.domains.includes(host) ? host : this.domains[0]
    const nonce = this.makeNonce(now + NONCE_TTL_MS, domain)
    return {
      domain,
      uri: `https://${domain}`,
      statement: 'Sign in to Purrfolio Recap to show this wallet is yours. This costs nothing and sends no transaction.',
      nonce,
      issuedAt: new Date(now).toISOString(),
    }
  }

  // random (32 hex) + expiry in ms (12 hex) + mac of both (32 hex): letters and digits only, as
  // the sign in message wants. The mac also covers the host the nonce was made for, so a nonce
  // asked for one host does not sign in a message that names the other.
  private makeNonce(expiresAt: number, domain: string): string {
    const body = `${randomBytes(16).toString('hex')}${expiresAt.toString(16).padStart(12, '0')}`
    return `${body}${this.nonceMac(body, domain)}`
  }

  // The first host keeps the mac of before 14 Dec, so nonces asked for just before a deploy work.
  private nonceMac(body: string, domain: string): string {
    const text = domain === this.domains[0] ? `nonce:${body}` : `nonce:${domain}:${body}`
    return createHmac('sha256', this.secret).update(text).digest('hex').slice(0, 32)
  }

  // The expiry of a nonce this server made for this host, or null when it is not one, or forged.
  private nonceExpiry(nonce: string, domain: string): number | null {
    if (!/^[0-9a-f]{76}$/.test(nonce)) return null
    const body = nonce.slice(0, 44)
    const given = Buffer.from(nonce.slice(44), 'hex')
    const expected = Buffer.from(this.nonceMac(body, domain), 'hex')
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
    return parseInt(body.slice(32), 16)
  }

  async verifySignIn(input: { address: string; signedMessage: Uint8Array; signature: Uint8Array }): Promise<VerifyResult> {
    const fields = parseSignInMessage(Buffer.from(input.signedMessage).toString('utf8'))
    if (!fields) return { ok: false, reason: 'not a sign in message' }
    if (fields.address !== input.address) return { ok: false, reason: 'address does not match the message' }
    if (!this.domains.includes(fields.domain)) return { ok: false, reason: 'wrong domain' }
    if (!fields.nonce) return { ok: false, reason: 'no nonce' }
    if (!verifySignature(input.address, input.signedMessage, input.signature)) {
      return { ok: false, reason: 'bad signature' }
    }
    if (!(await this.useNonce(fields.nonce, fields.domain))) return { ok: false, reason: 'nonce unknown or expired' }
    const expiresAt = this.now() + SESSION_TTL_MS
    // The Seeker Genesis Token. A node that fails or is slow never stops the sign in: the token
    // then says nothing, and the recap asks again (routes.ts).
    let seeker: boolean | null = null
    if (this.seeker) {
      try {
        seeker = await this.seeker(input.address)
      } catch {
        console.log('seeker genesis token not checked: rpc failed')
      }
    }
    return { ok: true, address: input.address, token: this.sign(input.address, expiresAt, seeker), expiresAt, seeker }
  }

  // A nonce works once. Asked only after the signature was found good, so only a real sign in
  // writes to the database.
  private async useNonce(nonce: string, domain: string): Promise<boolean> {
    const expiresAt = this.nonceExpiry(nonce, domain)
    if (expiresAt !== null) {
      const left = expiresAt - this.now()
      if (left <= 0 || left > NONCE_TTL_MS) return false
      return this.store.claim(`nonce-used:${nonce}`, left + 60_000)
    }
    // A nonce of the old kind (32 hex, kept in the database), asked for in the last minutes before
    // this server was deployed. It can go after 13 Dec.
    if (/^[0-9a-f]{32}$/.test(nonce)) return Boolean(await this.store.take(`nonce:${nonce}`))
    return false
  }

  // Returns the signed in wallet address, or null when the token is missing, forged or expired.
  readSession(token: string | undefined | null): string | null {
    return this.readSessionInfo(token)?.address ?? null
  }

  // Tokens: address.expires.mac (before 13 Dec, or the Seeker Genesis Token not known), or
  // address.expires.seeker.mac with seeker 1 or 0. The mac covers everything before it.
  readSessionInfo(token: string | undefined | null): Session | null {
    if (!token) return null
    const parts = token.split('.')
    if (parts.length !== 3 && parts.length !== 4) return null
    const mac = parts.at(-1)!
    const [address, expiresText] = parts
    const flag = parts.length === 4 ? parts[2] : null
    if (!address || !expiresText || !mac || (flag !== null && flag !== '0' && flag !== '1')) return null
    const expected = this.mac(parts.slice(0, -1).join('.'))
    const given = Buffer.from(mac, 'base64url')
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
    if (Number(expiresText) < this.now()) return null
    return { address, seeker: flag === null ? null : flag === '1' }
  }

  private sign(address: string, expiresAt: number, seeker: boolean | null = null): string {
    const body = seeker === null ? `${address}.${expiresAt}` : `${address}.${expiresAt}.${seeker ? 1 : 0}`
    return `${body}.${this.mac(body).toString('base64url')}`
  }

  private mac(body: string): Buffer {
    return createHmac('sha256', this.secret).update(body).digest()
  }
}
