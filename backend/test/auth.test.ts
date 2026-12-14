import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { test } from 'node:test'
import { Auth, parseSignInMessage } from '../src/auth.ts'
import { base58Decode, isSolanaAddress } from '../src/base58.ts'
import { createApp, MAX_BODY_BYTES } from '../src/routes.ts'
import { MemoryStore } from '../src/store.ts'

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

async function signedIn(auth: Auth, wallet = testWallet(), domain?: string, host?: string) {
  const challenge = await auth.createChallenge(host)
  const message = Buffer.from(signInMessage({ ...challenge, domain: domain ?? challenge.domain, address: wallet.address }))
  return { wallet, message, signature: sign(null, message, wallet.privateKey) }
}

const newAuth = (now?: () => number) => new Auth({ secret: 'test-secret', now })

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

// Two hosts (14 Dec): builds 1 to 3 ask without a host and show the wallet purrfolioapp.com;
// build 4 asks for recap.purrfolioapp.com, the host its wallet identity shows.
test('a challenge names the host asked for when it is ours, else purrfolioapp.com', async () => {
  const auth = newAuth()
  for (const [host, domain] of [
    [undefined, 'purrfolioapp.com'],
    ['recap.purrfolioapp.com', 'recap.purrfolioapp.com'],
    ['purrfolioapp.com', 'purrfolioapp.com'],
    ['evil.example', 'purrfolioapp.com'],
    ['RECAP.purrfolioapp.com', 'purrfolioapp.com'],
  ] as const) {
    const challenge = await auth.createChallenge(host)
    assert.equal(challenge.domain, domain)
    assert.equal(challenge.uri, `https://${domain}`)
  }
  assert.equal((await auth.createChallenge(42)).domain, 'purrfolioapp.com')
})

test('both hosts sign in; another host does not', async () => {
  for (const host of [undefined, 'recap.purrfolioapp.com']) {
    const auth = newAuth()
    const { wallet, message, signature } = await signedIn(auth, testWallet(), undefined, host)
    const result = await auth.verifySignIn({ address: wallet.address, signedMessage: message, signature })
    assert.equal(result.ok, true, `host ${host}`)
  }
  const auth = newAuth()
  const foreign = await signedIn(auth, testWallet(), 'purrfolioapp.com.evil.example', 'recap.purrfolioapp.com')
  assert.deepEqual(
    await auth.verifySignIn({ address: foreign.wallet.address, signedMessage: foreign.message, signature: foreign.signature }),
    { ok: false, reason: 'wrong domain' },
  )
})

// Decided 14 Dec: a nonce belongs to the host it was asked for. A message that names the other of
// our two hosts is refused like a made up nonce, so the host the wallet showed is the host the
// app asked for. Neither build mixes them: each asks for the host its wallet identity shows.
test('a nonce asked for one host does not sign in a message that names the other', async () => {
  const auth = newAuth()
  for (const [host, named] of [
    [undefined, 'recap.purrfolioapp.com'],
    ['recap.purrfolioapp.com', 'purrfolioapp.com'],
  ] as const) {
    const { wallet, message, signature } = await signedIn(auth, testWallet(), named, host)
    assert.deepEqual(await auth.verifySignIn({ address: wallet.address, signedMessage: message, signature }), {
      ok: false,
      reason: 'nonce unknown or expired',
    })
  }
})

test('http: the challenge takes an optional host; no body keeps purrfolioapp.com', async () => {
  const app = createApp({ auth: newAuth() })
  const ask = async (init: RequestInit) => (await (await app.request('/auth/challenge', { method: 'POST', ...init })).json()).domain
  assert.equal(await ask({}), 'purrfolioapp.com')
  assert.equal(await ask({ body: 'not json' }), 'purrfolioapp.com')
  assert.equal(await ask({ body: JSON.stringify({ host: 'evil.example' }) }), 'purrfolioapp.com')
  assert.equal(await ask({ body: JSON.stringify({ host: 'recap.purrfolioapp.com' }) }), 'recap.purrfolioapp.com')
  assert.equal(
    await ask({ headers: { 'content-type': 'application/json' }, body: JSON.stringify({ host: 'recap.purrfolioapp.com' }) }),
    'recap.purrfolioapp.com',
  )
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

// The nonce signed by the server (Foxy, 13 Dec): asking for one writes nothing; only a sign in
// with a good signature writes, once, that its nonce is used.
function countingStore(now: () => number) {
  const store = new MemoryStore(now)
  const writes: string[] = []
  const setMany = store.setMany.bind(store)
  const claim = store.claim.bind(store)
  store.setMany = (entries, keepMs) => {
    writes.push(...entries.map(([key]) => `set ${key.split(':')[0]}`))
    return setMany(entries, keepMs)
  }
  store.claim = (key, keepMs) => {
    writes.push(`claim ${key.split(':')[0]}`)
    return claim(key, keepMs)
  }
  return { store, writes }
}

test('asking for a nonce writes nothing; the nonce is letters and digits and carries its expiry', async () => {
  let clock = Date.UTC(2026, 11, 13, 12)
  const { store, writes } = countingStore(() => clock)
  const auth = new Auth({ secret: 'test-secret', store, now: () => clock })
  const nonces = new Set<string>()
  for (let i = 0; i < 50; i++) nonces.add((await auth.createChallenge()).nonce)
  assert.equal(writes.length, 0)
  assert.equal(nonces.size, 50)
  for (const nonce of nonces) assert.match(nonce, /^[0-9a-f]{76}$/)
  const { wallet, message, signature } = await signedIn(auth)
  assert.equal((await auth.verifySignIn({ address: wallet.address, signedMessage: message, signature })).ok, true)
  assert.deepEqual(writes, ['claim nonce-used'])
})

test('a bad signature, a forged or changed nonce, or another server\'s nonce writes nothing and fails', async () => {
  const clock = Date.UTC(2026, 11, 13, 12)
  const { store, writes } = countingStore(() => clock)
  const auth = new Auth({ secret: 'test-secret', store, now: () => clock })
  const other = new Auth({ secret: 'another-secret', now: () => clock })
  const wallet = testWallet()
  const tryNonce = async (nonce: string, signer = wallet) => {
    const message = Buffer.from(signInMessage({ domain: 'purrfolioapp.com', address: wallet.address, nonce, issuedAt: new Date(clock).toISOString(), statement: 'hi', uri: 'https://purrfolioapp.com' }))
    return auth.verifySignIn({ address: wallet.address, signedMessage: message, signature: sign(null, message, signer.privateKey) })
  }
  const good = (await auth.createChallenge()).nonce
  // A later expiry written in, with the old mac.
  const later = good.slice(0, 32) + (clock + 24 * 60 * 60 * 1000).toString(16).padStart(12, '0') + good.slice(44)
  for (const nonce of [later, (await other.createChallenge()).nonce, good.slice(0, 75) + (good[75] === 'a' ? 'b' : 'a'), 'madeupnonce']) {
    assert.deepEqual(await tryNonce(nonce), { ok: false, reason: 'nonce unknown or expired' })
  }
  assert.deepEqual(await tryNonce(good, testWallet()), { ok: false, reason: 'bad signature' })
  assert.deepEqual(writes, [])
  assert.equal((await tryNonce(good)).ok, true)
})

test('a nonce expires after 5 minutes, and two sign ins with one nonce at the same moment: only one gets in', async () => {
  let clock = Date.UTC(2026, 11, 13, 12)
  const auth = new Auth({ secret: 'test-secret', now: () => clock })
  const late = await signedIn(auth)
  clock += 5 * 60 * 1000
  assert.deepEqual(await auth.verifySignIn({ address: late.wallet.address, signedMessage: late.message, signature: late.signature }), { ok: false, reason: 'nonce unknown or expired' })
  const twice = await signedIn(auth)
  const input = { address: twice.wallet.address, signedMessage: twice.message, signature: twice.signature }
  const results = await Promise.all([auth.verifySignIn(input), auth.verifySignIn(input), auth.verifySignIn(input)])
  assert.equal(results.filter((result) => result.ok).length, 1)
  // Used, it stays used until well past its expiry.
  clock += 5 * 60 * 1000 + 30_000
  assert.equal((await auth.verifySignIn(input)).ok, false)
})

test('a nonce of the old kind, asked for just before the deploy, still works once', async () => {
  const store = new MemoryStore()
  const auth = new Auth({ secret: 'test-secret', store })
  const wallet = testWallet()
  const nonce = 'ab'.repeat(16)
  await store.setMany([[`nonce:${nonce}`, true]], 5 * 60 * 1000)
  const message = Buffer.from(signInMessage({ domain: 'purrfolioapp.com', address: wallet.address, nonce, issuedAt: new Date().toISOString(), statement: 'hi', uri: 'https://purrfolioapp.com' }))
  const input = { address: wallet.address, signedMessage: message, signature: sign(null, message, wallet.privateKey) }
  assert.equal((await auth.verifySignIn(input)).ok, true)
  assert.equal((await auth.verifySignIn(input)).ok, false)
})

test('the database down when the nonce is marked used: no session is handed out', async () => {
  const store = new MemoryStore()
  store.claim = async () => Promise.reject(new Error('db down'))
  const auth = new Auth({ secret: 'test-secret', store })
  const app = createApp({ auth })
  const challenge = await (await app.request('/auth/challenge', { method: 'POST' })).json()
  const wallet = testWallet()
  const message = Buffer.from(signInMessage({ ...challenge, address: wallet.address }))
  const response = await app.request('/auth/verify', { method: 'POST', body: JSON.stringify({ address: wallet.address, signedMessage: message.toString('base64'), signature: sign(null, message, wallet.privateKey).toString('base64') }) })
  assert.equal(response.status, 500)
  assert.ok(!(await response.text()).includes('token'))
})

test('every route refuses a body over 16 KB with 413, also one sent without its length', async () => {
  assert.equal(MAX_BODY_BYTES, 16 * 1024)
  const app = createApp({ auth: newAuth() })
  const big = JSON.stringify({ address: 'x', pad: 'a'.repeat(MAX_BODY_BYTES) })
  for (const path of ['/auth/verify', '/auth/challenge', '/wallets/check', '/recap', '/seal/prepare', '/nowhere']) {
    const response = await app.request(path, { method: 'POST', body: big })
    assert.equal(response.status, 413, path)
    assert.deepEqual(await response.json(), { error: 'request too large' })
  }
  const stream = new ReadableStream({
    start(controller) {
      for (let i = 0; i < 20; i++) controller.enqueue(new TextEncoder().encode('a'.repeat(1024)))
      controller.close()
    },
  })
  const streamed = await app.request('/auth/verify', { method: 'POST', body: stream, duplex: 'half' } as RequestInit)
  assert.equal(streamed.status, 413)
  // Just under the limit is read as usual (and refused for what it says).
  const fits = JSON.stringify({ address: 'x', pad: 'a'.repeat(MAX_BODY_BYTES - 40) })
  assert.ok(Buffer.byteLength(fits) <= MAX_BODY_BYTES)
  assert.equal((await app.request('/auth/verify', { method: 'POST', body: fits })).status, 400)
  assert.equal((await app.request('/health')).status, 200)
})
