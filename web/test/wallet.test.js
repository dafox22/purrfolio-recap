import assert from 'node:assert/strict'
import test from 'node:test'
import { isAddress, readWallet, shortAddress, wrong } from '../site/js/wallet.js'

const WALLET = 'AdcvkciZKEn3KtmVhohqfT5njJ9p3PFTubz1VXpJ8XfB'

test('an address is base58 text of 32 bytes', () => {
  assert.equal(isAddress(WALLET), true)
  assert.equal(isAddress('11111111111111111111111111111111'), true)
  for (const bad of ['', WALLET.slice(4), `${WALLET}A`, WALLET.replace('A', '0'), 'z'.repeat(44), '0x52908400098527886E0F7030069857D2E4169EE7']) assert.equal(isAddress(bad), false, bad)
})

test('reads an address, a name and an explorer link', () => {
  assert.deepEqual(readWallet(`  ${WALLET}\n`), { address: WALLET })
  assert.deepEqual(readWallet('Mittens.SKR'), { name: 'mittens.skr' })
  assert.deepEqual(readWallet('@mittens.sns'), { name: 'mittens.sns' })
  assert.deepEqual(readWallet(`https://solscan.io/account/${WALLET}?cluster=mainnet`), { address: WALLET })
  for (const bad of ['', 'mittens', 'mittens.eth', 'two words.skr', '<b>.x', `${WALLET} ${WALLET}`]) assert.equal(readWallet(bad), null, bad)
})

test('one wallet at a time', () => {
  const other = '11111111111111111111111111111111'
  for (const many of [`${WALLET} ${other}`, `${WALLET},${other}`, `${WALLET}\n${other}`, WALLET + other, 'a.skr b.sns', `https://x.io/${WALLET}?b=${other}`]) {
    assert.equal(readWallet(many), null, many)
    assert.match(wrong(many), /^One wallet at a time/, many)
  }
})

test('says what is wrong, without dashes and without a word of what was typed', () => {
  for (const bad of ['', 'mittens', 'mittens.eth', WALLET.slice(3), '0x52908400098527886E0F7030069857D2E4169EE7', '<img>']) {
    const text = wrong(bad)
    assert.ok(text.endsWith('.') && !/[\u2013\u2014]/.test(text), text)
    if (bad) assert.ok(!text.includes(bad))
  }
})

test('a short address', () => assert.equal(shortAddress(WALLET), 'Adcv…8XfB'))
