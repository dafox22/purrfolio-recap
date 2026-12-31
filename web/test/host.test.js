import assert from 'node:assert/strict'
import test from 'node:test'
import { HEADERS } from '../headers.js'
import { readFileSync } from 'node:fs'
import { hostConfig, LEGAL_PAGES, withName } from '../scripts/host.js'

const { routes } = hostConfig('https://backend.example')
const to = (method, path) => {
  for (const route of routes) {
    if (route.continue) continue
    if (route.handle) return 'file'
    const match = new RegExp(route.src).exec(path)
    if (match && (!route.methods || route.methods.includes(method))) return route.dest.replace('$1', match[1])
  }
}

test('hosted: every answer has the security headers', () => {
  assert.equal(routes[0].src, '^/.*$')
  assert.equal(routes[0].continue, true)
  for (const [name, value] of Object.entries(HEADERS)) assert.equal(routes[0].headers[name], value)
  assert.ok(routes[0].headers['strict-transport-security'])
})

test('hosted: only our own paths reach the backend', () => {
  assert.equal(to('GET', '/api/example'), 'https://backend.example/example')
  assert.equal(to('GET', '/api/web/recap/abc_123'), 'https://backend.example/web/recap/abc_123')
  assert.equal(to('POST', '/api/web/recap'), 'https://backend.example/web/recap')
  for (const [method, path] of [['GET', '/api/recap'], ['POST', '/api/auth/challenge'], ['GET', '/api/cron/daily'], ['GET', '/api/web/recap/a/b'], ['GET', '/api/web/recap/a%2Fb'], ['DELETE', '/api/web/recap'], ['GET', '/api/web/recap']]) assert.equal(to(method, path), 'file', path)
})

test('hosted: the backend has to be one https address', () => {
  for (const bad of ['http://a.example', 'https://a.example/', 'https://a.example/x', 'https://u:p@a.example']) assert.throws(() => hostConfig(bad), bad)
})

test('hosted: the legal pages get the name, and nothing is built without it', () => {
  for (const file of LEGAL_PAGES) {
    const page = readFileSync(new URL(`../site/${file}`, import.meta.url), 'utf8')
    const done = withName(page, 'Jana Nováková')
    assert.ok(done.includes('Jana Nováková') && !done.includes('[NAME]'))
    for (const bad of [undefined, ' ', '<b>x</b>', '[NAME]']) assert.throws(() => withName(page, bad))
  }
})

test('without its script the page never puts the pasted wallet into an address', () => {
  const page = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8')
  assert.doesNotMatch(page, /<input[^>]*\sname=/)
})
