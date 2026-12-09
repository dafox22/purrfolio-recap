import assert from 'node:assert/strict'
import { test } from 'node:test'
import { toDecisions, type TokenKind } from '../src/decisions.ts'
import type { Trade } from '../src/trades.ts'

const ME = 'me'
const KEEPER = 'keeper'
const DAY = 24 * 60 * 60
const kinds: Record<string, TokenKind> = { SOL: 'sol', JITOSOL: 'sol', USDC: 'stable', USDT: 'stable' }
const kindOf = (token: string): TokenKind => kinds[token] ?? 'token'
const prices: Record<string, number> = { SOL: 100, JITOSOL: 110, USDC: 1, USDT: 1, JUP: 0.5, WIF: 2, BONK: 0.00001 }

let next = 0
function row(tx: string, from: string, fromAmount: number, to: string, toAmount: number, extra: Partial<Trade> = {}): Trade {
  return {
    id: `row${next++}`,
    wallet: ME,
    txHash: tx,
    time: 1000,
    signer: ME,
    dex: 'orca',
    fromToken: from,
    toToken: to,
    fromAmount,
    toAmount,
    fromPrice: prices[from],
    toPrice: prices[to],
    usd: fromAmount * prices[from],
    anomalous: false,
    ...extra,
  }
}

test('a plain buy and a plain sell', () => {
  const [buy, sell] = toDecisions([row('a', 'SOL', 1, 'JUP', 200), row('b', 'JUP', 200, 'USDC', 100, { time: 2000 })], kindOf)
  assert.equal(buy.type, 'buy')
  assert.deepEqual(buy.sold, [{ token: 'SOL', amount: 1, usd: 100 }])
  assert.deepEqual(buy.bought, [{ token: 'JUP', amount: 200, usd: 100 }])
  assert.equal(buy.usd, 100)
  assert.equal(sell.type, 'sell')
})

test('a routed swap is one decision and the route token drops out', () => {
  const decisions = toDecisions([row('a', 'SOL', 1, 'USDC', 100), row('a', 'USDC', 100, 'JUP', 200)], kindOf)
  assert.equal(decisions.length, 1)
  assert.equal(decisions[0].type, 'buy')
  assert.deepEqual(decisions[0].sold.map((leg) => leg.token), ['SOL'])
  assert.deepEqual(decisions[0].bought.map((leg) => leg.token), ['JUP'])
  assert.equal(decisions[0].usd, 100)
})

test('a split route adds up', () => {
  const [decision] = toDecisions([row('a', 'SOL', 0.6, 'JUP', 120), row('a', 'SOL', 0.4, 'JUP', 80)], kindOf)
  assert.deepEqual(decision.sold, [{ token: 'SOL', amount: 1, usd: 100 }])
  assert.equal(decision.bought[0].amount, 200)
})

test('two unrelated swaps in one transaction keep all their tokens', () => {
  const [decision] = toDecisions([row('a', 'SOL', 1, 'JUP', 200), row('a', 'WIF', 50, 'USDC', 100)], kindOf)
  assert.equal(decision.type, 'swap')
  assert.deepEqual(decision.sold.map((leg) => leg.token).sort(), ['SOL', 'WIF'])
  assert.deepEqual(decision.bought.map((leg) => leg.token).sort(), ['JUP', 'USDC'])
})

test('token to token is a swap, SOL to a stablecoin is a base move', () => {
  assert.equal(toDecisions([row('a', 'JUP', 200, 'WIF', 50)], kindOf)[0].type, 'swap')
  assert.equal(toDecisions([row('a', 'SOL', 1, 'USDC', 100)], kindOf)[0].type, 'base')
})

test('staking moves and stable to stable swaps are no decisions', () => {
  assert.deepEqual(toDecisions([row('a', 'SOL', 1.1, 'JITOSOL', 1)], kindOf), [])
  assert.deepEqual(toDecisions([row('a', 'USDC', 100, 'USDT', 100)], kindOf), [])
})

test('dust under 5 dollars is ignored', () => {
  assert.deepEqual(toDecisions([row('a', 'SOL', 0.04, 'JUP', 8)], kindOf), [])
  assert.equal(toDecisions([row('a', 'SOL', 0.05, 'JUP', 10)], kindOf).length, 1)
})

test('a token with no price is sized by the other side', () => {
  const [decision] = toDecisions([row('a', 'BONK', 1_000_000, 'SOL', 0.1, { fromPrice: NaN })], kindOf)
  assert.equal(decision.usd, 10)
})

test('DCA fills signed by a keeper become one plan', () => {
  const fills = [0, 1, 2, 3].map((n) => row(`dca${n}`, 'USDC', 25, 'JUP', 50, { signer: KEEPER, time: 1000 + n * DAY }))
  const own = row('own', 'SOL', 1, 'WIF', 50, { time: 1000 + DAY / 2 })
  const decisions = toDecisions([...fills, own], kindOf)
  assert.equal(decisions.length, 2)
  const plan = decisions.find((decision) => decision.plan)!
  assert.equal(plan.fills, 4)
  assert.equal(plan.time, 1000)
  assert.equal(plan.usd, 100)
  assert.deepEqual(plan.bought, [{ token: 'JUP', amount: 200, usd: 100 }])
})

test('fills far apart or of another pair are separate plans', () => {
  const decisions = toDecisions(
    [
      row('a', 'USDC', 25, 'JUP', 50, { signer: KEEPER, time: 1000 }),
      row('b', 'USDC', 25, 'JUP', 50, { signer: KEEPER, time: 1000 + 30 * DAY }),
      row('c', 'USDC', 25, 'WIF', 12, { signer: KEEPER, time: 1000 + 31 * DAY }),
    ],
    kindOf,
  )
  assert.equal(decisions.length, 3)
  assert.ok(decisions.every((decision) => decision.plan && decision.fills === 1))
})

test('small fills of one plan are judged together, not as dust', () => {
  const fills = [0, 1, 2].map((n) => row(`dca${n}`, 'USDC', 2, 'JUP', 4, { signer: KEEPER, time: 1000 + n * DAY }))
  assert.equal(toDecisions(fills, kindOf).length, 1)
})

test('the same transaction seen from two wallets stays two decisions', () => {
  const decisions = toDecisions([row('a', 'SOL', 1, 'JUP', 200), row('a', 'SOL', 1, 'JUP', 200, { wallet: 'other', signer: 'other' })], kindOf)
  assert.equal(decisions.length, 2)
})
