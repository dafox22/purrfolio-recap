import assert from 'node:assert/strict'
import { createServer, request } from 'node:http'
import test, { after, before } from 'node:test'
import { createSite } from '../serve.js'

const asked = []
const backend = createServer((req, res) => {
  asked.push(`${req.method} ${req.url} ${JSON.stringify(req.headers.cookie ?? null)}`)
  res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}')
})
let site
let base
const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)))
before(async () => {
  site = createSite({ backend: `http://127.0.0.1:${await listen(backend)}` })
  base = `http://127.0.0.1:${await listen(site)}`
})
after(() => (site.close(), backend.close()))

test('the page comes with the security headers', async () => {
  const page = await fetch(base)
  assert.equal(page.status, 200)
  const policy = page.headers.get('content-security-policy')
  assert.match(policy, /script-src 'self';/)
  assert.match(policy, /connect-src 'self';/)
  assert.equal(page.headers.get('x-content-type-options'), 'nosniff')
  assert.doesNotMatch(await page.text(), /<script(?![^>]*\ssrc=)|\son\w+=/)
})

test('unknown paths get the 404 page and a real 404', async () => {
  for (const path of ['/nope', '/recap/abc', '/404.html', '/.env', '/story/nope.js']) {
    const page = await fetch(base + path)
    assert.equal(page.status, 404, path)
    assert.match(await page.text(), /<title>/, path)
  }
})

test('the privacy page and the terms of the web are there and every page links to them', async () => {
  for (const [path, title] of [['/web-privacy.html', 'Privacy on the web'], ['/web-terms.html', 'Terms on the web']]) {
    const page = await fetch(base + path)
    assert.equal(page.status, 200)
    assert.match(await page.text(), new RegExp(`<h1>${title}</h1>`))
    for (const from of ['/', '/nope', '/web-privacy.html', '/web-terms.html']) assert.ok((await (await fetch(base + from)).text()).includes(`href="${path}"`), `${from} ${path}`)
  }
})

test('another host name is refused', async () => {
  const { port } = new URL(base)
  const status = await new Promise((resolve, reject) => request({ port, host: '127.0.0.1', path: '/', headers: { host: 'evil.example' } }, (res) => (res.resume(), resolve(res.statusCode))).on('error', reject).end())
  assert.equal(status, 403)
})

test('no file outside the site', async () => {
  const port = new URL(base).port
  for (const path of ['/../package.json', '/%2e%2e/package.json', '/story/../../package.json', '/..%2f..%2fbackend/.env.local', '/%']) {
    const status = await new Promise((resolve, reject) => request({ port, host: '127.0.0.1', path }, (res) => (res.resume(), resolve(res.statusCode))).on('error', reject).end())
    assert.ok([400, 404].includes(status), `${path} ${status}`)
  }
})

test('only our own paths reach the backend, without cookies', async () => {
  asked.length = 0
  await fetch(`${base}/api/example`, { headers: { cookie: 'a=b' } })
  await fetch(`${base}/api/web/recap/abc_123`)
  await fetch(`${base}/api/web/recap`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
  for (const path of ['/api/recap', '/api/auth/nonce', '/api/web/recap/a%2Fb', '/api/cron']) assert.equal((await fetch(base + path)).status, 404, path)
  assert.equal((await fetch(`${base}/api/web/recap`, { method: 'POST', body: 'x'.repeat(3000) })).status, 413)
  assert.deepEqual(asked, ['GET /example null', 'GET /web/recap/abc_123 null', 'POST /web/recap null'])
})

test('a backend that stops half way does not end the server', async () => {
  const broken = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'application/json', 'content-length': '1000' })
    res.write('{"a":')
    setTimeout(() => res.destroy(), 20)
  })
  await new Promise((resolve) => broken.listen(0, '127.0.0.1', resolve))
  const site = createSite({ backend: `http://127.0.0.1:${broken.address().port}` })
  await new Promise((resolve) => site.listen(0, '127.0.0.1', resolve))
  const at = `http://127.0.0.1:${site.address().port}`
  await assert.rejects(fetch(`${at}/api/web/status`).then((answer) => answer.text()))
  assert.equal((await fetch(`${at}/`)).status, 200)
  site.close()
  broken.close()
})
