import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { test } from 'node:test'
import { Auth } from '../src/auth.ts'
import { base58Decode } from '../src/base58.ts'
import { Coingecko } from '../src/coingecko.ts'
import { MemoryJobStore } from '../src/job-store.ts'
import { EXAMPLE_WALLET, OWNER_MAX_ADDED_WALLETS, OWNER_MAX_ADDED_WALLETS_NO_SEEKER, RecapJobs } from '../src/recap-jobs.ts'
import { createApp } from '../src/routes.ts'
import { holdsGenesisToken, isGenesisMint, SGT_GROUP_ADDRESS, TOKEN_2022_PROGRAM } from '../src/seeker.ts'
import { base58Encode, SolanaRpc } from '../src/solana.ts'
import { MemoryStore } from '../src/store.ts'
import { Tokens } from '../src/tokens.ts'

// Bytes of a Token-2022 mint with the given extensions, laid out as the chain keeps them.
const OTHER_GROUP = base58Encode(Buffer.alloc(32, 7))
function mint(options: { member?: string | null; pointer?: string | null; type?: number; extra?: boolean } = {}) {
  const parts: Buffer[] = [Buffer.alloc(165, 0), Buffer.from([options.type ?? 1])]
  const ext = (type: number, data: Buffer) => {
    const head = Buffer.alloc(4)
    head.writeUInt16LE(type, 0)
    head.writeUInt16LE(data.length, 2)
    parts.push(head, data)
  }
  // An unrelated extension first (transfer fee config is type 1), to walk past.
  if (options.extra) ext(1, Buffer.alloc(108, 3))
  const pointer = options.pointer === undefined ? SGT_GROUP_ADDRESS : options.pointer
  if (pointer !== null) ext(18, Buffer.concat([Buffer.alloc(32, 9), Buffer.from(base58Decode(pointer))]))
  const member = options.member === undefined ? SGT_GROUP_ADDRESS : options.member
  if (member !== null) ext(23, Buffer.concat([Buffer.alloc(32, 5), Buffer.from(base58Decode(member)), Buffer.alloc(8, 1)]))
  return Buffer.concat(parts)
}

test('a mint is an SGT only when its group member and its metadata pointer are both the SGT group', () => {
  assert.equal(isGenesisMint(mint()), true)
  assert.equal(isGenesisMint(mint({ extra: true })), true)
  assert.equal(isGenesisMint(mint({ member: OTHER_GROUP })), false)
  assert.equal(isGenesisMint(mint({ pointer: OTHER_GROUP })), false)
  assert.equal(isGenesisMint(mint({ member: null })), false)
  assert.equal(isGenesisMint(mint({ pointer: null })), false)
  // A token account (type 2), not a mint.
  assert.equal(isGenesisMint(mint({ type: 2 })), false)
  // Cut short in the middle of an extension, or no extensions at all.
  assert.equal(isGenesisMint(mint().subarray(0, 200)), false)
  assert.equal(isGenesisMint(Buffer.alloc(82)), false)
})

// A Solana node that answers the two questions from a list of token accounts and mints.
function fakeNode(accounts: { mint: string; amount: string; state?: string }[], mints: Record<string, { owner: string; data: Buffer } | null>, options: { fail?: string } = {}) {
  const asked: { method: string; params: unknown[] }[] = []
  const fetchFn = (async (_url: string, init: RequestInit) => {
    const { method, params } = JSON.parse(String(init.body))
    asked.push({ method, params })
    if (options.fail === method) return new Response('no', { status: 503 })
    if (method === 'getTokenAccountsByOwner') {
      assert.equal(params[1].programId, TOKEN_2022_PROGRAM)
      assert.equal(params[2].encoding, 'jsonParsed')
      const value = accounts.map((account) => ({ pubkey: 'x', account: { owner: TOKEN_2022_PROGRAM, data: { parsed: { info: { mint: account.mint, state: account.state ?? 'initialized', tokenAmount: { amount: account.amount } } } } } }))
      return Response.json({ jsonrpc: '2.0', id: 1, result: { value } })
    }
    if (method === 'getMultipleAccounts') {
      assert.ok(params[0].length <= 100)
      const value = params[0].map((address: string) => {
        const found = mints[address]
        return found ? { owner: found.owner, data: [found.data.toString('base64'), 'base64'] } : null
      })
      return Response.json({ jsonrpc: '2.0', id: 1, result: { value } })
    }
    throw new Error(`unexpected ${method}`)
  }) as typeof fetch
  return { rpc: new SolanaRpc({ url: 'http://node', fetchFn }), asked }
}

const address = (n: number) => base58Encode(Buffer.alloc(32, n))

test('a wallet holds an SGT: an account with a balance, its mint an SGT; a frozen account counts too', async () => {
  const sgt = address(1)
  const { rpc } = fakeNode([{ mint: address(2), amount: '5' }, { mint: sgt, amount: '1', state: 'frozen' }], { [address(2)]: { owner: TOKEN_2022_PROGRAM, data: mint({ member: OTHER_GROUP }) }, [sgt]: { owner: TOKEN_2022_PROGRAM, data: mint() } })
  assert.equal(await holdsGenesisToken(rpc, address(9)), true)
})

test('no SGT: an SGT sent away (balance 0), a lookalike of another program, a missing mint, no accounts', async () => {
  const sgt = address(1)
  const lookalike = address(3)
  const gone = address(4)
  const { rpc, asked } = fakeNode([{ mint: sgt, amount: '0' }, { mint: lookalike, amount: '1' }, { mint: gone, amount: '1' }], { [sgt]: { owner: TOKEN_2022_PROGRAM, data: mint() }, [lookalike]: { owner: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', data: mint() }, [gone]: null })
  assert.equal(await holdsGenesisToken(rpc, address(9)), false)
  // The empty account's mint is not even asked for.
  assert.deepEqual(asked.find((call) => call.method === 'getMultipleAccounts')!.params[0], [lookalike, gone])
  const empty = fakeNode([], {})
  assert.equal(await holdsGenesisToken(empty.rpc, address(9)), false)
  assert.deepEqual(empty.asked.map((call) => call.method), ['getTokenAccountsByOwner'])
})

test('many token accounts are asked for 100 mints at a time', async () => {
  const accounts = Array.from({ length: 250 }, (_, i) => ({ mint: base58Encode(Buffer.from([...Buffer.alloc(30, 1), i >> 8, i & 255])), amount: '1' }))
  const mints = Object.fromEntries(accounts.map((account) => [account.mint, { owner: TOKEN_2022_PROGRAM, data: mint({ member: OTHER_GROUP }) }]))
  mints[accounts[249].mint] = { owner: TOKEN_2022_PROGRAM, data: mint() }
  const { rpc, asked } = fakeNode(accounts, mints)
  assert.equal(await holdsGenesisToken(rpc, address(9)), true)
  assert.deepEqual(asked.filter((call) => call.method === 'getMultipleAccounts').map((call) => (call.params[0] as string[]).length), [100, 100, 50])
})

test('a node that fails or answers in an unknown shape throws: it is never read as "no SGT" here', async () => {
  await assert.rejects(holdsGenesisToken(fakeNode([], {}, { fail: 'getTokenAccountsByOwner' }).rpc, address(9)))
  await assert.rejects(holdsGenesisToken(fakeNode([{ mint: address(1), amount: '1' }], {}, { fail: 'getMultipleAccounts' }).rpc, address(9)))
  const odd = new SolanaRpc({ url: 'http://node', fetchFn: (async () => Response.json({ jsonrpc: '2.0', id: 1, result: { value: [{ account: { data: 'base64 bytes' } }] } })) as unknown as typeof fetch })
  await assert.rejects(holdsGenesisToken(odd, address(9)))
})

// Sign in, as in auth.test.ts.
function testWallet() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  return { address: base58Encode(publicKey.export({ format: 'der', type: 'spki' }).subarray(-32)), privateKey }
}
async function signIn(auth: Auth, wallet = testWallet()) {
  const challenge = await auth.createChallenge()
  const message = Buffer.from(
    [`${challenge.domain} wants you to sign in with your Solana account:`, wallet.address, '', challenge.statement, '', `URI: ${challenge.uri}`, 'Version: 1', 'Chain ID: solana:mainnet', `Nonce: ${challenge.nonce}`, `Issued At: ${challenge.issuedAt}`].join('\n'),
  )
  const result = await auth.verifySignIn({ address: wallet.address, signedMessage: message, signature: sign(null, message, wallet.privateKey) })
  assert.ok(result.ok)
  return { wallet, token: result.token, seeker: result.seeker }
}

test('the sign in token says whether the wallet held an SGT; a failing node still signs in, saying nothing', async () => {
  const yes = new Auth({ secret: 's', seeker: async () => true })
  const { wallet, token } = await signIn(yes)
  assert.deepEqual(yes.readSessionInfo(token), { address: wallet.address, seeker: true })
  assert.equal(yes.readSession(token), wallet.address)
  const no = new Auth({ secret: 's', seeker: async () => false })
  assert.equal(no.readSessionInfo((await signIn(no)).token)?.seeker, false)
  const down = new Auth({ secret: 's', seeker: async () => Promise.reject(new Error('node down')) })
  const unknown = await signIn(down)
  assert.equal(down.readSessionInfo(unknown.token)?.seeker, null)
  assert.equal(unknown.token.split('.').length, 3)
  // The answer to the app says the same, so it can show how many wallets it may add.
  assert.equal((await signIn(yes)).seeker, true)
  assert.equal((await signIn(no)).seeker, false)
  assert.equal((await signIn(down)).seeker, null)
})

test('the flag cannot be changed, added or taken away; a token from before still works', async () => {
  const auth = new Auth({ secret: 's', seeker: async () => false })
  const { wallet, token } = await signIn(auth)
  const [who, expires, flag, mac] = token.split('.')
  assert.equal(flag, '0')
  assert.equal(auth.readSessionInfo([who, expires, '1', mac].join('.')), null)
  assert.equal(auth.readSessionInfo([who, expires, mac].join('.')), null)
  assert.equal(auth.readSessionInfo([who, expires, '2', mac].join('.')), null)
  // A token of the old form, as signed before 13 Dec.
  const old = new Auth({ secret: 's' })
  const before = await signIn(old, wallet)
  assert.deepEqual(auth.readSessionInfo(before.token), { address: wallet.address, seeker: null })
})

// The route: how many wallets the signed in wallet may add.
function recapApp(seeker: (address: string) => Promise<boolean>, auth: Auth) {
  const coingecko = new Coingecko({ apiKey: 'test', fetchFn: (async () => Response.json({ data: [] })) as unknown as typeof fetch, sleep: async () => {}, maxPerMinute: 1_000_000 })
  const store = new MemoryJobStore()
  const jobs = new RecapJobs({ coingecko, tokens: new Tokens({ coingecko, store: new MemoryStore() }), cache: new MemoryStore(), store, log: () => {} })
  return { app: createApp({ auth, jobs, seeker }), jobs, store }
}
const ask = (app: ReturnType<typeof createApp>, token: string, wallets: string[], timeZone = 'UTC') =>
  app.request('/recap', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ wallets, timeZone }) })

test('without an SGT only the signed in wallet, with one ten others', async () => {
  assert.equal(OWNER_MAX_ADDED_WALLETS, 10)
  assert.equal(OWNER_MAX_ADDED_WALLETS_NO_SEEKER, 0)
  const others = Array.from({ length: 10 }, (_, i) => address(20 + i))
  const without = new Auth({ secret: 's', seeker: async () => false })
  const a = recapApp(async () => false, without)
  const me = await signIn(without)
  assert.equal((await ask(a.app, me.token, [me.wallet.address])).status, 200)
  // Not next to its own wallet and not in its place.
  for (const set of [[me.wallet.address, others[0]], [others[0]]]) {
    const refused = await ask(a.app, me.token, set)
    assert.equal(refused.status, 429)
    assert.equal((await refused.json()).reason, 'wallets')
  }
  // The example wallet is for everyone.
  assert.equal((await ask(a.app, me.token, [me.wallet.address, EXAMPLE_WALLET])).status, 200)
  await a.jobs.idle()
  const withSgt = new Auth({ secret: 's', seeker: async () => true })
  const b = recapApp(async () => true, withSgt)
  const you = await signIn(withSgt)
  assert.equal((await ask(b.app, you.token, [you.wallet.address, ...others.slice(0, 9)])).status, 200)
  await b.jobs.idle()
})

test('an old token or a failed check at sign in is asked again at the recap, and the answer is not kept', async () => {
  const old = new Auth({ secret: 's' })
  const me = await signIn(old)
  let asked = 0
  let answer: boolean | Error = true
  const { app, jobs } = recapApp(async () => {
    asked++
    if (answer instanceof Error) throw answer
    return answer
  }, old)
  assert.equal((await ask(app, me.token, [me.wallet.address, address(40), address(41)])).status, 200)
  assert.equal(asked, 1)
  // The node fails now: not known is not "no". The app is told to ask again, not that it has too
  // many wallets (Foxy, 15 Dec).
  answer = new Error('node down')
  const later = await ask(app, me.token, [me.wallet.address, address(42)], 'Europe/Prague')
  assert.equal(later.status, 503)
  assert.equal((await later.json()).reason, 'seeker')
  assert.equal(asked, 2)
  // What needs no token is not held up: the wallets added before, and the signed in wallet alone.
  assert.equal((await ask(app, me.token, [me.wallet.address, address(40)], 'Europe/Prague')).status, 200)
  assert.equal((await ask(app, me.token, [me.wallet.address], 'Europe/Prague')).status, 200)
  asked = 2
  // The node is back: asked again, nothing was kept from before.
  answer = true
  assert.equal((await ask(app, me.token, [me.wallet.address, address(42)], 'Asia/Tokyo')).status, 200)
  assert.equal(asked, 3)
  await jobs.idle()
})

test('GET /seeker: yes, no, or null while the node does not answer; a session that says it is believed', async () => {
  const old = new Auth({ secret: 's' })
  const me = await signIn(old)
  let asked = 0
  let answer: boolean | Error = new Error('node down')
  const { app } = recapApp(async () => {
    asked++
    if (answer instanceof Error) throw answer
    return answer
  }, old)
  const get = (token?: string) => app.request('/seeker', { headers: token ? { authorization: `Bearer ${token}` } : {} })
  assert.equal((await get()).status, 401)
  assert.equal(asked, 0, 'nobody without a session makes the node work')
  assert.deepEqual(await (await get(me.token)).json(), { seeker: null })
  answer = true
  assert.deepEqual(await (await get(me.token)).json(), { seeker: true })
  answer = false
  assert.deepEqual(await (await get(me.token)).json(), { seeker: false })
  assert.equal(asked, 3)
  const known = await signIn(new Auth({ secret: 's', seeker: async () => true }))
  assert.deepEqual(await (await get(known.token)).json(), { seeker: true })
  assert.equal(asked, 3)
})

test('a token that says no SGT is believed: the node is not asked at the recap', async () => {
  const auth = new Auth({ secret: 's', seeker: async () => false })
  const me = await signIn(auth)
  let asked = 0
  const { app, jobs } = recapApp(async () => {
    asked++
    return true
  }, auth)
  assert.equal((await ask(app, me.token, [me.wallet.address, address(50), address(51)])).status, 429)
  assert.equal(asked, 0)
  await jobs.idle()
})

// Helius (Foxy, 13 Dec): 3 s for the whole check, and the node's address in no error (the real
// address carries the API key). The address here is a made-up one on a reserved test domain: it
// holds no key, only a marker the test looks for.
const NODE_URL = 'https://rpc-node.example.invalid/NODE-ADDRESS-MARKER'

test('the whole check gets 3 s, both questions together; a node that hangs fails it in time', async () => {
  const { checkGenesisToken, SEEKER_CHECK_MS } = await import('../src/seeker.ts')
  assert.equal(SEEKER_CHECK_MS, 3_000)
  // Each question alone is under its own timeout, together they are past the deadline.
  const slow = (async (_url: string, init: RequestInit) => {
    await new Promise((resolve) => setTimeout(resolve, 40))
    const { method } = JSON.parse(String(init.body))
    if (method === 'getTokenAccountsByOwner') return Response.json({ jsonrpc: '2.0', id: 1, result: { value: [{ account: { data: { parsed: { info: { mint: address(1), tokenAmount: { amount: '1' } } } } } }] } })
    return Response.json({ jsonrpc: '2.0', id: 1, result: { value: [{ owner: TOKEN_2022_PROGRAM, data: [mint().toString('base64'), 'base64'] }] } })
  }) as unknown as typeof fetch
  const rpc = new SolanaRpc({ url: NODE_URL, fetchFn: slow, timeoutMs: 60 })
  assert.equal(await checkGenesisToken(rpc, address(9), 200), true)
  const started = Date.now()
  await assert.rejects(checkGenesisToken(rpc, address(9), 60), /no answer in time/)
  assert.ok(Date.now() - started < 150)
  // A node that never answers: the timeout of the question ends it.
  const hang = new SolanaRpc({ url: NODE_URL, timeoutMs: 30, fetchFn: ((_url: string, init: RequestInit) => new Promise((_, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason)))) as unknown as typeof fetch })
  await assert.rejects(checkGenesisToken(hang, address(9), 1_000), (error: Error) => error.message === 'solana rpc: getTokenAccountsByOwner did not answer')
})

test('no error of the node names its address: refused, down, 429 or slow', async () => {
  const answers: (() => Promise<Response>)[] = [
    async () => Promise.reject(new TypeError(`fetch failed: ${NODE_URL}`)),
    async () => new Response('Too Many Requests', { status: 429 }),
    async () => Response.json({ jsonrpc: '2.0', id: 1, error: { code: -32005, message: `rate limited ${NODE_URL}` } }),
  ]
  for (const answer of answers) {
    const rpc = new SolanaRpc({ url: NODE_URL, fetchFn: answer as unknown as typeof fetch })
    const error = await holdsGenesisToken(rpc, address(9)).then(() => null, (caught: Error) => caught)
    assert.ok(error)
    assert.ok(!error.message.includes('NODE-ADDRESS-MARKER') && !error.message.includes('example.invalid'), error.message)
  }
})

test('a sign in with Helius down or slow still signs in, saying nothing, within the deadline', async () => {
  const { checkGenesisToken } = await import('../src/seeker.ts')
  const down = new SolanaRpc({ url: NODE_URL, fetchFn: (async () => new Response('Too Many Requests', { status: 429 })) as unknown as typeof fetch })
  const lines: string[] = []
  const log = console.log
  console.log = (line: string) => lines.push(String(line))
  try {
    const auth = new Auth({ secret: 's', seeker: (wallet) => checkGenesisToken(down, wallet, 100) })
    const { token } = await signIn(auth)
    assert.equal(auth.readSessionInfo(token)?.seeker, null)
  } finally {
    console.log = log
  }
  assert.deepEqual(lines, ['seeker genesis token not checked: rpc failed'])
})
