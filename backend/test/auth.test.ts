import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { test } from 'node:test'
import { Auth, parseSignInMessage } from '../src/auth.ts'
import { base58Decode, isSolanaAddress } from '../src/base58.ts'
import { createApp } from '../src/routes.ts'

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

function base58Encode(bytes: Uint8Array): string {
  let value = BigInt('0x' + Buffer.from(bytes).toString('hex'))
  let out = ''
  while (value > 0n) {
    out = ALPHABET[Number(value % 58n)] + out
    value /= 58n
  }
  for (const byte of bytes) {
    if (byte !== 0) break
    out = '1' + out
  }
  return out
}

// A throwaway wallet made for the test.
function testWallet() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const raw = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32)
  return { address: base58Encode(raw), privateKey }
}

function signInMessage(fields: { domain: string; address: string; nonce: string; issuedAt: string; statement: string; uri: string }) {
  return [
    `${fields.domain} wants you to sign in with your Solana account:`,
    fields.address,
    '',
    fields.statement,
    '',
    `URI: ${fields.uri}`,
    'Version: 1',
    'Chain ID: solana:mainnet',
    `Nonce: ${fields.nonce}`,
    `Issued At: ${fields.issuedAt}`,
  ].join('\n')
}

async function signedIn(auth: Auth, wallet = testWallet(), domain?: string) {
  const challenge = await auth.createChallenge()
  const message = Buffer.from(signInMessage({ ...challenge, domain: domain ?? challenge.domain, address: wallet.address }))
  return { wallet, message, signature: sign(null, message, wallet.privateKey) }
}

const newAuth = (now?: () => number) => new Auth({ domain: 'purrfolioapp.com', secret: 'test-secret', now })

test('base58 round trip and address check', async () => {
  const wallet = testWallet()
  assert.equal(base58Decode(wallet.address).length, 32)
  assert.ok(isSolanaAddress(wallet.address))
  assert.ok(isSolanaAddress('JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'))
  assert.ok(!isSolanaAddress('not an address'))
  assert.ok(!isSolanaAddress('0OIl' + wallet.address.slice(4)))
})

test('parses a sign in message', async () => {
  const wallet = testWallet()
  const fields = parseSignInMessage(
    signInMessage({ domain: 'purrfolioapp.com', address: wallet.address, nonce: 'abc12345', issuedAt: 'now', statement: 'hi', uri: 'https://purrfolioapp.com' }),
  )
  assert.equal(fields?.domain, 'purrfolioapp.com')
  assert.equal(fields?.address, wallet.address)
  assert.equal(fields?.nonce, 'abc12345')
  assert.equal(parseSignInMessage('hello'), null)
})

test('a correct signature gives a session', async () => {
  const auth = newAuth()
  const { wallet, message, signature } = await signedIn(auth)
  const result = await auth.verifySignIn({ address: wallet.address, signedMessage: message, signature })
  assert.ok(result.ok)
  assert.equal(auth.readSession(result.token), wallet.address)
})

test('a nonce works only once', async () => {
  const auth = newAuth()
  const { wallet, message, signature } = await signedIn(auth)
  assert.ok((await auth.verifySignIn({ address: wallet.address, signedMessage: message, signature })).ok)
  assert.ok(!(await auth.verifySignIn({ address: wallet.address, signedMessage: message, signature })).ok)
})

test('rejects a signature from another wallet', async () => {
  const auth = newAuth()
  const { wallet, message } = await signedIn(auth)
  const other = testWallet()
  const result = await auth.verifySignIn({ address: wallet.address, signedMessage: message, signature: sign(null, message, other.privateKey) })
  assert.deepEqual(result, { ok: false, reason: 'bad signature' })
})

test('rejects another domain, an unknown nonce and an expired nonce', async () => {
  const auth = newAuth()
  const wrongDomain = await signedIn(auth, testWallet(), 'evil.example')
  assert.deepEqual(
    await auth.verifySignIn({ address: wrongDomain.wallet.address, signedMessage: wrongDomain.message, signature: wrongDomain.signature }),
    { ok: false, reason: 'wrong domain' },
  )

  const wallet = testWallet()
  const message = Buffer.from(
    signInMessage({ domain: 'purrfolioapp.com', address: wallet.address, nonce: 'madeupnonce', issuedAt: 'now', statement: 'hi', uri: 'https://purrfolioapp.com' }),
  )
  assert.deepEqual(await auth.verifySignIn({ address: wallet.address, signedMessage: message, signature: sign(null, message, wallet.privateKey) }), {
    ok: false,
    reason: 'nonce unknown or expired',
  })

  let clock = 1_000_000
  const timed = newAuth(() => clock)
  const late = await signedIn(timed)
  clock += 6 * 60 * 1000
  assert.deepEqual(await timed.verifySignIn({ address: late.wallet.address, signedMessage: late.message, signature: late.signature }), {
    ok: false,
    reason: 'nonce unknown or expired',
  })
})

test('rejects a forged or expired session token', async () => {
  let clock = 1_000_000
  const auth = newAuth(() => clock)
  const { wallet, message, signature } = await signedIn(auth)
  const result = await auth.verifySignIn({ address: wallet.address, signedMessage: message, signature })
  assert.ok(result.ok)
  const other = testWallet()
  assert.equal(auth.readSession(result.token.replace(wallet.address, other.address)), null)
  assert.equal(auth.readSession('garbage'), null)
  clock += 31 * 24 * 60 * 60 * 1000
  assert.equal(auth.readSession(result.token), null)
})

test('http: sign in, then check a wallet set', async () => {
  const auth = newAuth()
  const app = createApp({ auth })
  const challenge = await (await app.request('/auth/challenge', { method: 'POST' })).json()
  const wallet = testWallet()
  const message = Buffer.from(signInMessage({ ...challenge, address: wallet.address }))
  const verifyResponse = await app.request('/auth/verify', {
    method: 'POST',
    body: JSON.stringify({
      address: wallet.address,
      signedMessage: message.toString('base64'),
      signature: sign(null, message, wallet.privateKey).toString('base64'),
    }),
  })
  assert.equal(verifyResponse.status, 200)
  const { token } = await verifyResponse.json()

  const check = (wallets: unknown[], bearer = token) =>
    app.request('/wallets/check', { method: 'POST', headers: { authorization: `Bearer ${bearer}` }, body: JSON.stringify({ wallets }) })

  const extra = testWallet().address
  assert.equal((await check([wallet.address, extra])).status, 200)
  // The signed in wallet may be left out, for example when it is the bot of the set.
  assert.equal((await check([extra])).status, 200)
  assert.equal((await check([wallet.address, 'nonsense'])).status, 400)
  assert.equal((await check([wallet.address, extra, extra])).status, 400)
  assert.equal((await check([wallet.address, ...Array.from({ length: 10 }, () => testWallet().address)])).status, 400)
  assert.equal((await check([wallet.address], 'bad')).status, 401)
})
