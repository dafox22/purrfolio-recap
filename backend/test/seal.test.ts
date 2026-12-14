import assert from 'node:assert/strict'
import { createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto'
import { test } from 'node:test'
import { Auth } from '../src/auth.ts'
import { base58Decode } from '../src/base58.ts'
import { createApp } from '../src/routes.ts'
import { MemoryPromiseStore, sealGoal, sealMemo, Seals } from '../src/seal.ts'
import { base58Encode, FeePayer, MEMO_PROGRAM, memoMessage, SolanaRpc } from '../src/solana.ts'

const NOW = Date.UTC(2026, 11, 10, 18, 0, 0)
const SPKI = Buffer.from('302a300506032b6570032100', 'hex')

// A key pair made for one test. Nothing of it is ever written down.
function newKey() {
  const pair = generateKeyPairSync('ed25519')
  const seed = pair.privateKey.export({ format: 'der', type: 'pkcs8' }).subarray(-32)
  const publicKey = pair.publicKey.export({ format: 'der', type: 'spki' }).subarray(-32)
  return { seed, publicKey, address: base58Encode(publicKey) }
}

const BLOCKHASH = base58Encode(newKey().publicKey)

// A stand in for the Solana node. `landed`: signatures the cluster confirmed.
function fakeRpc(state: { balance?: number; height?: number; landed?: Map<string, unknown>; down?: boolean } = {}) {
  const calls: string[] = []
  const fetchFn = (async (_url: string | URL | Request, init?: RequestInit) => {
    const { method, params } = JSON.parse(String(init?.body)) as { method: string; params: unknown[] }
    calls.push(method)
    if (state.down) return new Response('busy', { status: 503 })
    const result = () => {
      if (method === 'getBalance') return { value: state.balance ?? 50_000_000 }
      if (method === 'getLatestBlockhash') return { value: { blockhash: BLOCKHASH, lastValidBlockHeight: (state.height ?? 900) + 100 } }
      if (method === 'getBlockHeight') return state.height ?? 900
      const signature = (params[0] as string[])[0]
      const landed = state.landed?.has(signature)
      return { value: [landed ? { err: state.landed!.get(signature), confirmationStatus: 'confirmed' } : null] }
    }
    return Response.json({ jsonrpc: '2.0', id: 1, result: result() })
  }) as typeof fetch
  return { rpc: new SolanaRpc({ url: 'http://rpc.test', fetchFn }), calls, state }
}

const RECAP = 'recap-1'

function setup(options: { rpc?: Parameters<typeof fakeRpc>[0]; tries?: number } = {}) {
  let clock = NOW
  const payer = newKey()
  const wallet = newKey()
  const fake = fakeRpc(options.rpc)
  const promises = new MemoryPromiseStore(() => clock)
  const lines: string[] = []
  const seals = new Seals({
    feePayer: new FeePayer(base58Encode(payer.seed)),
    rpc: fake.rpc,
    promises,
    // Every wallet of a test owns the finished recap "recap-1".
    hasRecap: async (_wallet, recap) => recap === RECAP,
    secret: 'test secret',
    now: () => clock,
    log: (line) => lines.push(line),
    tries: options.tries,
  })
  const tick = (ms: number) => (clock += ms)
  // The transaction handed out last can never land any more: a minute passed and its blockhash expired.
  const expire = () => {
    tick(61_000)
    fake.state.height = (fake.state.height ?? 900) + 1000
  }
  return { seals, promises, payer, wallet, lines, ...fake, tick, expire }
}

// Reads a transaction the way a wallet would: the signatures, then the message.
function readTransaction(base64: string) {
  const bytes = Buffer.from(base64, 'base64')
  assert.equal(bytes[0], 2, 'two signature places')
  return { first: bytes.subarray(1, 65), second: bytes.subarray(65, 129), message: bytes.subarray(129) }
}

test('the memo message holds the fee payer, the wallet, the Memo program and the text, nothing else', () => {
  const payer = newKey()
  const wallet = newKey()
  const memo = 'Purrfolio Recap 2026 | goal: Stake $SKR'
  const message = Buffer.from(memoMessage({ feePayer: payer.address, signer: wallet.address, blockhash: BLOCKHASH, memo }))
  const text = Buffer.from(memo)
  const expected = Buffer.concat([
    Buffer.from([2, 1, 1, 3]),
    payer.publicKey,
    wallet.publicKey,
    base58Decode(MEMO_PROGRAM),
    base58Decode(BLOCKHASH),
    Buffer.from([1, 2, 1, 1, text.length]),
    text,
  ])
  assert.deepEqual(message, expected)
  assert.throws(() => memoMessage({ feePayer: payer.address, signer: payer.address, blockhash: BLOCKHASH, memo }), /fee payer/)
  assert.throws(() => memoMessage({ feePayer: payer.address, signer: 'not an address', blockhash: BLOCKHASH, memo }))
})

test('the fee payer key is read from a keypair or a seed, and a wrong one is refused without showing it', () => {
  const key = newKey()
  assert.equal(new FeePayer(base58Encode(key.seed)).address, key.address)
  assert.equal(new FeePayer(base58Encode(Buffer.concat([key.seed, key.publicKey]))).address, key.address)
  assert.equal(new FeePayer(JSON.stringify([...key.seed, ...key.publicKey])).address, key.address)
  const other = newKey()
  const mixed = base58Encode(Buffer.concat([key.seed, other.publicKey]))
  for (const bad of [mixed, 'abc', '[1,2,3]', '', '0OIl']) {
    assert.throws(
      () => new FeePayer(bad),
      (error: Error) => bad.length < 8 || !error.message.includes(bad),
    )
  }
})

test('only a clean goal can be sealed', () => {
  for (const goal of ['Stake $SKR', 'Fewer memecoins', 'Try DeFi', 'Fewer night trades', 'Stake $SOL', 'My own goal', "Don't ape, read first!", 'Méně memecoinů']) {
    assert.equal(sealGoal(goal), goal)
  }
  const bad = ['', ' ', 'Stake  $SKR', ' Stake', 'Stake ', 'send 5 SOL', 'visit evil.com', 'a/b', 'me@you', 'one two three four five six seven', 'x'.repeat(17), 'word '.repeat(9) + 'word', 'line\nbreak', '<b>hi</b>', 42, null, undefined, { goal: 'x' }]
  for (const goal of bad) assert.equal(sealGoal(goal), null, `refused: ${JSON.stringify(goal)}`)
  assert.equal(sealMemo('Try DeFi'), 'Purrfolio Recap 2026 | goal: Try DeFi')
})

test('prepare hands out a memo transaction signed by the fee payer only', async () => {
  const { seals, payer, wallet, lines } = setup()
  const result = await seals.prepare(wallet.address, 'Stake $SKR', RECAP)
  assert.ok(result.ok)
  const { first, second, message } = readTransaction(result.transaction)
  assert.deepEqual(Buffer.from(message), Buffer.from(memoMessage({ feePayer: payer.address, signer: wallet.address, blockhash: BLOCKHASH, memo: 'Purrfolio Recap 2026 | goal: Stake $SKR' })))
  assert.ok(verify(null, message, createPublicKey({ key: Buffer.concat([SPKI, payer.publicKey]), format: 'der', type: 'spki' }), first), 'the fee payer signed these bytes')
  assert.deepEqual(second, Buffer.alloc(64), 'the place of the wallet is empty')
  // Nothing that could point at a person or at the key is logged.
  const logged = lines.join('\n')
  for (const secret of [wallet.address, payer.address, 'Stake', base58Encode(payer.seed), base58Encode(first)]) assert.ok(!logged.includes(secret))
})

test('a goal that breaks the rules is refused before anything is asked or counted', async () => {
  const { seals, wallet, calls } = setup({ tries: 1 })
  assert.deepEqual(await seals.prepare(wallet.address, 'send 5 SOL to me', RECAP), { ok: false, reason: 'bad_goal' })
  assert.deepEqual(calls, [])
  assert.ok((await seals.prepare(wallet.address, 'Try DeFi', RECAP)).ok, 'the refused goal did not use up the day')
})

test('a wallet gets a few tries, for good, and wallets do not share a limit', async () => {
  const { seals, wallet, tick, expire } = setup({ tries: 2 })
  assert.ok((await seals.prepare(wallet.address, 'Try DeFi', RECAP)).ok)
  expire()
  assert.ok((await seals.prepare(wallet.address, 'Try DeFi', RECAP)).ok)
  expire()
  assert.deepEqual(await seals.prepare(wallet.address, 'Try DeFi', RECAP), { ok: false, reason: 'limit' })
  tick(3 * 24 * 60 * 60 * 1000)
  assert.deepEqual(await seals.prepare(wallet.address, 'Try DeFi', RECAP), { ok: false, reason: 'limit' }, 'another day brings no new tries')
  // No cap for all wallets together: any number of other wallets can still seal.
  for (let i = 0; i < 20; i++) assert.ok((await seals.prepare(newKey().address, 'Try DeFi', RECAP)).ok)
})

test('a wallet without a finished recap of its own cannot seal, and nothing is asked or counted', async () => {
  const { seals, wallet, calls } = setup({ tries: 1 })
  for (const recap of ['another-recap', '', undefined, 7, 'x'.repeat(101)]) {
    assert.deepEqual(await seals.prepare(wallet.address, 'Try DeFi', recap), { ok: false, reason: 'no_recap' })
  }
  assert.deepEqual(calls, [])
  assert.ok((await seals.prepare(wallet.address, 'Try DeFi', RECAP)).ok)
})

test('the tries are counted before the Solana node is asked', async () => {
  const { seals, wallet, calls, expire } = setup({ tries: 1 })
  assert.ok((await seals.prepare(wallet.address, 'Try DeFi', RECAP)).ok)
  expire()
  calls.length = 0
  assert.deepEqual(await seals.prepare(wallet.address, 'Try DeFi', RECAP), { ok: false, reason: 'limit' })
  // Only how the transaction handed out before ended, no balance and no blockhash.
  assert.deepEqual(calls, ['getSignatureStatuses', 'getBlockHeight'])
})

test('an empty fee payer pauses sealing, says so, and uses up no try', async () => {
  // Under the minimum an account on Solana has to keep, the fee would be refused.
  const { seals, wallet, state, lines } = setup({ rpc: { balance: 900_000 }, tries: 1 })
  assert.deepEqual(await seals.prepare(wallet.address, 'Try DeFi', RECAP), { ok: false, reason: 'empty' })
  assert.deepEqual(await seals.prepare(wallet.address, 'Try DeFi', RECAP), { ok: false, reason: 'empty' })
  assert.ok(lines.some((line) => line.includes('out of SOL')))
  state.balance = 50_000_000
  assert.ok((await seals.prepare(wallet.address, 'Try DeFi', RECAP)).ok, 'with SOL again the one try is still there')
})

test('a fee payer that runs low is said in the log, with no address', async () => {
  const { seals, wallet, payer, lines } = setup({ rpc: { balance: 2_000_000 } })
  assert.ok((await seals.prepare(wallet.address, 'Try DeFi', RECAP)).ok)
  const warning = lines.find((line) => line.includes('running low'))
  assert.ok(warning)
  assert.ok(!warning.includes(payer.address))
})

test('a silent Solana node turns sealing off and uses up no try', async () => {
  const { seals, wallet, state } = setup({ rpc: { down: true }, tries: 1 })
  assert.deepEqual(await seals.prepare(wallet.address, 'Try DeFi', RECAP), { ok: false, reason: 'off' })
  state.down = false
  assert.ok((await seals.prepare(wallet.address, 'Try DeFi', RECAP)).ok)
})

test('the promise is stored only when Solana confirmed the transaction of the ticket', async () => {
  const { seals, promises, wallet, state, tick } = setup()
  const prepared = await seals.prepare(wallet.address, 'Fewer memecoins', RECAP)
  assert.ok(prepared.ok)
  const signature = base58Encode(readTransaction(prepared.transaction).first)

  assert.deepEqual(await seals.confirm(wallet.address, prepared.ticket), { status: 'pending' })
  assert.equal(await promises.get(wallet.address, 2026), null)

  tick(1500)
  state.landed = new Map([[signature, null]])
  assert.deepEqual(await seals.confirm(wallet.address, prepared.ticket), { status: 'sealed', signature })
  const stored = await seals.read(wallet.address)
  assert.deepEqual(stored, { wallet: wallet.address, year: 2026, goal: 'Fewer memecoins', signature, createdAt: NOW + 1500 })
})

test('a transaction that never landed expires, one that landed with an error failed', async () => {
  const { seals, promises, wallet, state, expire, tick } = setup()
  const prepared = await seals.prepare(wallet.address, 'Try DeFi', RECAP)
  assert.ok(prepared.ok)
  expire()
  assert.deepEqual(await seals.confirm(wallet.address, prepared.ticket), { status: 'expired' })
  tick(1500)
  state.landed = new Map([[base58Encode(readTransaction(prepared.transaction).first), { InstructionError: [0, 'Custom'] }]])
  assert.deepEqual(await seals.confirm(wallet.address, prepared.ticket), { status: 'failed' })
  assert.equal(await promises.get(wallet.address, 2026), null)
})

test('a ticket that was changed, belongs to another wallet or is old is refused', async () => {
  const { seals, promises, wallet, state, tick, calls } = setup()
  const prepared = await seals.prepare(wallet.address, 'Try DeFi', RECAP)
  assert.ok(prepared.ok)
  state.landed = new Map([[base58Encode(readTransaction(prepared.transaction).first), null]])
  calls.length = 0

  const [body, mac] = prepared.ticket.split('.')
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url').toString()), goal: 'Send me money' })).toString('base64url')
  for (const ticket of [`${forged}.${mac}`, `${body}.${mac.slice(0, -2)}AA`, body, '', 12, null, `${body}.${mac}.x`]) {
    assert.deepEqual(await seals.confirm(wallet.address, ticket), { status: 'bad_ticket' })
  }
  assert.deepEqual(await seals.confirm(newKey().address, prepared.ticket), { status: 'bad_ticket' }, 'another wallet cannot use it')
  assert.deepEqual(calls, [], 'a bad ticket costs no question to the node')
  assert.equal(await promises.get(wallet.address, 2026), null)

  tick(16 * 60 * 1000)
  assert.deepEqual(await seals.confirm(wallet.address, prepared.ticket), { status: 'bad_ticket' }, 'too old')
})

test('a wallet seals once: no second transaction is prepared, and the first seal stays', async () => {
  const { seals, wallet, state, calls, expire, tick } = setup()
  // Two transactions handed out, the second after the first had expired. Should both have
  // landed all the same, the first stays.
  const first = await seals.prepare(wallet.address, 'Try DeFi', RECAP)
  expire()
  const second = await seals.prepare(wallet.address, 'Stake $SOL', RECAP)
  assert.ok(first.ok && second.ok)
  const firstSignature = base58Encode(readTransaction(first.transaction).first)
  tick(1500)
  state.landed = new Map([
    [firstSignature, null],
    [base58Encode(readTransaction(second.transaction).first), null],
  ])
  assert.deepEqual(await seals.confirm(wallet.address, first.ticket), { status: 'sealed', signature: firstSignature })
  // The second one landed too, but the promise that is stored is the first.
  assert.deepEqual(await seals.confirm(wallet.address, second.ticket), { status: 'sealed', signature: firstSignature })
  assert.equal((await seals.read(wallet.address))!.goal, 'Try DeFi')

  calls.length = 0
  assert.deepEqual(await seals.prepare(wallet.address, 'Fewer memecoins', RECAP), { ok: false, reason: 'sealed' })
  assert.deepEqual(calls, [], 'nothing is asked of the node for a wallet that has sealed')
})

test('one live transaction per wallet: the same one again, no second one while it can land', async () => {
  const { seals, wallet, state, calls, tick } = setup({ tries: 2 })
  const first = await seals.prepare(wallet.address, 'Try DeFi', RECAP)
  assert.ok(first.ok)
  const signature = base58Encode(readTransaction(first.transaction).first)

  // The wallet was closed and the user taps again: the very same transaction, no try used, and
  // only one question to the node (the block height is not asked within a minute).
  calls.length = 0
  tick(5000)
  const again = await seals.prepare(wallet.address, 'Try DeFi', RECAP)
  assert.ok(again.ok)
  assert.equal(again.transaction, first.transaction)
  assert.deepEqual(calls, ['getSignatureStatuses'])
  // Its ticket confirms the same transaction.
  tick(1500)
  state.landed = new Map([[signature, null]])
  assert.deepEqual(await seals.confirm(wallet.address, again.ticket), { status: 'sealed', signature })

  // Another wallet: a new goal waits while the first transaction can still land.
  const other = setup({ tries: 2 })
  assert.ok((await other.seals.prepare(other.wallet.address, 'Try DeFi', RECAP)).ok)
  assert.deepEqual(await other.seals.prepare(other.wallet.address, 'Stake $SOL', RECAP), { ok: false, reason: 'busy' })
  other.expire()
  const second = await other.seals.prepare(other.wallet.address, 'Stake $SOL', RECAP)
  assert.ok(second.ok, 'once it expired, a new one is built')
  other.expire()
  assert.deepEqual(await other.seals.prepare(other.wallet.address, 'Stake $SOL', RECAP), { ok: false, reason: 'limit' }, 'it used the second try')
})

test('a transaction that landed while the app did not know is found at the next tap', async () => {
  const { seals, wallet, state, tick } = setup()
  const first = await seals.prepare(wallet.address, 'Try DeFi', RECAP)
  assert.ok(first.ok)
  tick(30_000)
  state.landed = new Map([[base58Encode(readTransaction(first.transaction).first), null]])
  assert.deepEqual(await seals.prepare(wallet.address, 'Stake $SOL', RECAP), { ok: false, reason: 'sealed' })
  assert.equal((await seals.read(wallet.address))!.goal, 'Try DeFi')
})

test('two taps at the same moment build one transaction', async () => {
  const { seals, wallet } = setup()
  const [a, b] = await Promise.all([seals.prepare(wallet.address, 'Try DeFi', RECAP), seals.prepare(wallet.address, 'Try DeFi', RECAP)])
  assert.equal([a, b].filter((result) => result.ok).length, 1)
  assert.deepEqual([a, b].find((result) => !result.ok), { ok: false, reason: 'busy' })
})

test('confirm asks the block height only once a blockhash can have expired, and keeps an answer a second', async () => {
  const { seals, wallet, calls, tick } = setup()
  const prepared = await seals.prepare(wallet.address, 'Try DeFi', RECAP)
  assert.ok(prepared.ok)
  calls.length = 0
  // Many polls in the same second: one question to the node.
  for (let i = 0; i < 20; i++) assert.deepEqual(await seals.confirm(wallet.address, prepared.ticket), { status: 'pending' })
  assert.deepEqual(calls, ['getSignatureStatuses'])
  // The app asks every 1.5 s: a new question each time, still no block height.
  calls.length = 0
  for (let i = 0; i < 10; i++) {
    tick(1500)
    await seals.confirm(wallet.address, prepared.ticket)
  }
  assert.ok(calls.every((method) => method === 'getSignatureStatuses'))
  assert.equal(calls.length, 10)
  // After a minute the block height is asked too.
  calls.length = 0
  tick(50_000)
  assert.deepEqual(await seals.confirm(wallet.address, prepared.ticket), { status: 'pending' })
  assert.deepEqual(calls, ['getSignatureStatuses', 'getBlockHeight'])
})

// Signs a throwaway wallet in through the routes and returns its session token.
async function signInThroughRoutes(app: ReturnType<typeof createApp>) {
  const pair = generateKeyPairSync('ed25519')
  const address = base58Encode(pair.publicKey.export({ format: 'der', type: 'spki' }).subarray(-32))
  const challenge = (await (await app.request('/auth/challenge', { method: 'POST' })).json()) as { domain: string; statement: string; uri: string; nonce: string; issuedAt: string }
  const message = Buffer.from(
    [`${challenge.domain} wants you to sign in with your Solana account:`, address, '', challenge.statement, '', `URI: ${challenge.uri}`, 'Version: 1', 'Chain ID: solana:mainnet', `Nonce: ${challenge.nonce}`, `Issued At: ${challenge.issuedAt}`].join('\n'),
  )
  const response = await app.request('/auth/verify', {
    method: 'POST',
    body: JSON.stringify({ address, signedMessage: message.toString('base64'), signature: sign(null, message, pair.privateKey).toString('base64') }),
  })
  const { token } = (await response.json()) as { token: string }
  return { address, token }
}

test('the seal routes need a session, seal only for the signed in wallet and say when sealing is off', async () => {
  const { seals, state, tick } = setup()
  const auth = new Auth({ secret: 'test-secret' })
  const app = createApp({ auth, seals })
  const call = (path: string, token?: string, body?: unknown) =>
    app.request(path, { method: body === undefined ? 'GET' : 'POST', headers: token ? { authorization: `Bearer ${token}` } : {}, body: body === undefined ? undefined : JSON.stringify(body) })

  assert.equal((await call('/seal')).status, 401)
  assert.equal((await call('/seal/prepare', undefined, { goal: 'Try DeFi' })).status, 401)
  assert.equal((await call('/seal/confirm', 'not a token', { ticket: 'x' })).status, 401)

  const me = await signInThroughRoutes(app)
  assert.deepEqual(await (await call('/seal', me.token)).json(), { enabled: true, promise: null })
  assert.equal((await call('/seal/prepare', me.token, { goal: 'send 5 SOL' })).status, 400)
  assert.equal((await call('/seal/prepare', me.token, {})).status, 400)

  assert.equal((await call('/seal/prepare', me.token, { goal: 'Try DeFi' })).status, 403)
  const prepared = await call('/seal/prepare', me.token, { goal: 'Try DeFi', recap: RECAP, wallet: 'ignored', memo: 'ignored' })
  assert.equal(prepared.status, 200)
  const { transaction, ticket } = (await prepared.json()) as { transaction: string; ticket: string }
  const { message, first } = readTransaction(transaction)
  // The second account of the message is the signed in wallet, whatever the request said.
  assert.equal(base58Encode(message.subarray(4 + 32, 4 + 64)), me.address)
  assert.ok(Buffer.from(message).toString('latin1').endsWith('Purrfolio Recap 2026 | goal: Try DeFi'))

  // Another goal while that transaction can still land: wait (apps show "try again").
  const busy = await call('/seal/prepare', me.token, { goal: 'Stake $SOL', recap: RECAP })
  assert.equal(busy.status, 423)
  assert.equal(((await busy.json()) as { reason?: string }).reason, 'busy')

  // Someone else who got hold of the ticket cannot use it.
  const other = await signInThroughRoutes(app)
  tick(1500)
  state.landed = new Map([[base58Encode(first), null]])
  assert.equal((await call('/seal/confirm', other.token, { ticket })).status, 400)
  assert.deepEqual(await (await call('/seal', other.token)).json(), { enabled: true, promise: null })

  assert.deepEqual(await (await call('/seal/confirm', me.token, { ticket })).json(), { status: 'sealed', signature: base58Encode(first) })
  const mine = (await (await call('/seal', me.token)).json()) as { promise: { goal: string; signature: string } }
  assert.equal(mine.promise.goal, 'Try DeFi')
  assert.equal(mine.promise.signature, base58Encode(first))

  // A wallet seals once.
  assert.equal((await call('/seal/prepare', me.token, { goal: 'Stake $SOL', recap: RECAP })).status, 409)

  // An empty fee payer: the answer says why, so the app can tell the user.
  state.balance = 0
  const paused = await call('/seal/prepare', other.token, { goal: 'Try DeFi', recap: RECAP })
  assert.equal(paused.status, 503)
  assert.equal(((await paused.json()) as { reason?: string }).reason, 'empty')

  // A server without a fee payer: the app is told, and nothing can be prepared.
  const off = createApp({ auth })
  assert.deepEqual(await (await off.request('/seal', { headers: { authorization: `Bearer ${me.token}` } })).json(), { enabled: false, promise: null })
  assert.equal((await off.request('/seal/prepare', { method: 'POST', headers: { authorization: `Bearer ${me.token}` }, body: JSON.stringify({ goal: 'Try DeFi' }) })).status, 503)
})
