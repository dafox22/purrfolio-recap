// The local web server of the web Recap: npm start, then http://localhost:4600.
// It serves site/ and the built story, answers unknown paths with the 404 page and a real 404, and
// passes only the paths of ROUTES on to our backend (BACKEND_URL, http://localhost:8787 by default).

import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { pipeline, Readable } from 'node:stream'
import { pathToFileURL } from 'node:url'
import { constants, createBrotliCompress } from 'node:zlib'
import { HEADERS } from './headers.js'

const ROOT = import.meta.dirname
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
}
const SMALLER = new Set(['.html', '.css', '.js', '.json', '.txt'])

// [method, path on the site, path on the backend]
const ROUTES = [
  ['GET', /^\/api\/example$/, () => '/example'],
  ['GET', /^\/api\/web\/status$/, () => '/web/status'],
  ['POST', /^\/api\/web\/recap$/, () => '/web/recap'],
  ['GET', /^\/api\/web\/recap\/([\w-]{1,64})$/, (m) => `/web/recap/${m[1]}`],
  ['POST', /^\/api\/web\/resolve$/, () => '/web/resolve'],
  ['GET', /^\/api\/web\/logo$/, (m, url) => `/web/logo${url.search}`],
]

async function fileOf(path) {
  const inside = normalize(decodeURIComponent(path))
  if (inside.includes('\0') || inside.split(sep).some((part) => part.startsWith('.') && part !== '.well-known')) return null
  const file = inside.startsWith('/story/') ? join(ROOT, 'dist', inside) : join(ROOT, 'site', inside === '/' ? 'index.html' : inside)
  const found = await stat(file).catch(() => null)
  return found?.isFile() && TYPES[extname(file)] ? { file, size: found.size } : null
}

// A visitor who leaves, or a backend that stops half way, ends this one answer and not the server.
const send = (...streams) => pipeline(...streams, () => {})

function sendFile(req, res, { file, size }, status = 200) {
  const type = extname(file)
  // The built files carry a hash in their name, so they can be kept for good.
  const kept = /\/dist\/story\/.*[-.][0-9a-f]{8,}\.\w+$/.test(file) || /\/site\/(fonts|img)\//.test(file)
  const headers = { ...HEADERS, 'content-type': TYPES[type], 'cache-control': kept ? 'public, max-age=31536000, immutable' : 'no-cache' }
  if (SMALLER.has(type) && /\bbr\b/.test(req.headers['accept-encoding'] ?? '')) {
    res.writeHead(status, { ...headers, 'content-encoding': 'br', vary: 'accept-encoding' })
    if (req.method === 'HEAD') return res.end()
    return send(createReadStream(file), createBrotliCompress({ params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }), res)
  }
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '')
  if (range && status === 200) {
    const from = Number(range[1])
    const to = Math.min(range[2] ? Number(range[2]) : size - 1, size - 1)
    if (from > to) return res.writeHead(416, { 'content-range': `bytes */${size}` }).end()
    res.writeHead(206, { ...headers, 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${to}/${size}`, 'content-length': to - from + 1 })
    return send(createReadStream(file, { start: from, end: to }), res)
  }
  res.writeHead(status, { ...headers, 'accept-ranges': 'bytes', 'content-length': size })
  if (req.method === 'HEAD') return res.end()
  send(createReadStream(file), res)
}

async function pass(req, res, url, backend) {
  for (const [method, path, target] of ROUTES) {
    const match = path.exec(url.pathname)
    if (!match || method !== req.method) continue
    const chunks = []
    let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > 2048) return res.writeHead(413, HEADERS).end()
      chunks.push(chunk)
    }
    const answer = await fetch(backend + target(match, url), {
      method,
      headers: method === 'POST' ? { 'content-type': req.headers['content-type'] ?? '' } : {},
      body: method === 'POST' ? Buffer.concat(chunks) : undefined,
      signal: AbortSignal.timeout(30_000),
    }).catch(() => null)
    if (!answer) return res.writeHead(502, { ...HEADERS, 'content-type': TYPES['.json'] }).end('{"error":"no answer"}')
    const headers = { ...HEADERS, 'content-type': answer.headers.get('content-type') ?? TYPES['.json'], 'cache-control': answer.headers.get('cache-control') ?? 'no-store' }
    res.writeHead(answer.status, headers)
    if (!answer.body) return res.end()
    return send(Readable.fromWeb(answer.body), res)
  }
  res.writeHead(404, { ...HEADERS, 'content-type': TYPES['.json'] }).end('{"error":"not found"}')
}

export function createSite({ backend }) {
  return createServer(async (req, res) => {
    try {
      // Another website can point its own name at this computer, but not ask under the name localhost.
      if (!/^(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(req.headers.host ?? '')) return res.writeHead(403, HEADERS).end()
      const url = new URL(req.url, 'http://site')
      if (url.pathname.startsWith('/api/')) return await pass(req, res, url, backend)
      if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, HEADERS).end()
      const file = await fileOf(url.pathname)
      sendFile(req, res, file ?? (await fileOf('/404.html')), file && url.pathname !== '/404.html' ? 200 : 404)
    } catch {
      if (!res.headersSent) res.writeHead(400, HEADERS)
      res.end()
    }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 4600)
  // Only this computer can open it.
  createSite({ backend: process.env.BACKEND_URL ?? 'http://localhost:8787' }).listen(port, '127.0.0.1', () => console.log(`Web Recap on http://localhost:${port}`))
}
