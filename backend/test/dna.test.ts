import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { classifyToken, type DnaResult } from '../src/dna.ts'

interface Sample {
  symbol: string
  address: string
  onchainTags: string[]
  coinCategories: string[] | null
}

// Real answers from the Coingecko API for well known Solana tokens, fetched on 9 Dec 2026.
const samples: Sample[] = JSON.parse(readFileSync(new URL('./fixtures/dna-samples.json', import.meta.url), 'utf8'))

function groupOf(symbol: string): DnaResult {
  const sample = samples.find((item) => item.symbol === symbol)
  assert.ok(sample, `no sample for ${symbol}`)
  return classifyToken({
    address: sample.address,
    onchainTags: sample.onchainTags,
    coinCategories: sample.coinCategories ?? [],
  })
}

test('cat coins win over memecoins', () => {
  assert.equal(groupOf('POPCAT'), 'cats')
  assert.equal(groupOf('MEW'), 'cats')
})

test('a meme category or the Pump Fun label makes a memecoin', () => {
  assert.equal(groupOf('WIF'), 'memes')
  assert.equal(groupOf('BONK'), 'memes')
  assert.equal(groupOf('TRUMP'), 'memes')
  // "Ai Agents" and "Pump Fun": memecoins come before AI agents.
  assert.equal(groupOf('FARTCOIN'), 'memes')
})

test('DePIN comes before AI agents', () => {
  assert.equal(groupOf('RENDER'), 'depin')
  assert.equal(groupOf('HNT'), 'depin')
})

test('infrastructure comes before DeFi', () => {
  assert.equal(groupOf('PYTH'), 'infra')
})

test('DeFi tokens', () => {
  assert.equal(groupOf('JUP'), 'defi')
  assert.equal(groupOf('RAY'), 'defi')
})

test('a pump.fun token with no other label is a memecoin', () => {
  assert.equal(classifyToken({ address: '6XEEexamplexxxxxxxxxxxxxxxxxxxxxxxxxxxxxpump' }), 'memes')
  assert.equal(classifyToken({ address: 'Abc', onchainTags: ['Pump Fun'] }), 'memes')
  assert.equal(classifyToken({ address: 'Abc', fromPumpFunLaunchpad: true }), 'memes')
})

test('a token with no label that is not from pump.fun goes to Other', () => {
  assert.equal(classifyToken({ address: 'Abc' }), 'other')
  assert.equal(classifyToken({ address: 'Abc', onchainTags: ['Someones Thing'] }), 'other')
})

test('chain, fund and index categories are ignored', () => {
  assert.equal(
    classifyToken({ address: 'Abc', coinCategories: ['Solana Ecosystem', 'Multicoin Capital Portfolio', 'GMCI Meme Index'] }),
    'other',
  )
})

test('SOL, liquid staking tokens and stablecoins are left out', () => {
  assert.equal(classifyToken({ address: 'So11111111111111111111111111111111111111112' }), 'excluded')
  assert.equal(classifyToken({ address: 'Abc', coinCategories: ['Liquid Staking Tokens', 'Liquid Staked SOL'] }), 'excluded')
  assert.equal(classifyToken({ address: 'Abc', coinCategories: ['Stablecoins', 'USD Stablecoin'] }), 'excluded')
})
