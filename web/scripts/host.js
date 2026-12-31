// The hosted web Recap: npm run host writes .vercel/output (Vercel's Build Output API, version 3),
// the files of site/ and the built story, with the headers of headers.js and the same few paths to
// our backend as serve.js. BACKEND_URL says which backend: it is not in the browser's files.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { HEADERS } from '../headers.js'

const web = join(import.meta.dirname, '..')

export function hostConfig(backend) {
  const url = new URL(backend)
  if (url.protocol !== 'https:' || url.origin !== backend) throw new Error('BACKEND_URL has to be https://host, with nothing after it')
  const api = (method, src, dest) => ({ src: `^/api/${src}$`, methods: [method], dest: `${backend}/${dest}` })
  return {
    version: 3,
    routes: [
      { src: '^/.*$', headers: { ...HEADERS, 'strict-transport-security': 'max-age=63072000' }, continue: true },
      // The names of these files change with what is in them, so they can be kept for good.
      { src: '^/story/[\\w-]+-[0-9a-f]{12}\\.(?:js|css)$', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
      { src: '^/(?:fonts|img)/.*$', headers: { 'cache-control': 'public, max-age=604800' }, continue: true },
      api('GET', 'example', 'example'),
      api('GET', 'web/status', 'web/status'),
      api('POST', 'web/recap', 'web/recap'),
      api('GET', 'web/recap/([\\w-]{1,64})', 'web/recap/$1'),
      api('POST', 'web/resolve', 'web/resolve'),
      api('GET', 'web/logo', 'web/logo'),
      { src: '^/404\\.html$', status: 404, dest: '/404.html' },
      { handle: 'filesystem' },
      { src: '^/$', dest: '/index.html' },
      { src: '^/.*$', status: 404, dest: '/404.html' },
    ],
  }
}

// The privacy pages and the terms, of the web and of the Seeker app, name who runs Recap. The name is not in this public repository:
// the files say [NAME], and the host fills it in from the variable LEGAL_NAME.
export const LEGAL_PAGES = ['web-privacy.html', 'web-terms.html', 'privacy.html', 'terms.html']
export function withName(page, name) {
  if (!name?.trim() || /[<>&"\[\]]/.test(name)) throw new Error('LEGAL_NAME is not set, or is not a plain name')
  if (!page.includes('[NAME]')) throw new Error('A legal page has no [NAME]')
  return page.replaceAll('[NAME]', () => name.trim())
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.BACKEND_URL) throw new Error('BACKEND_URL is not set')
  const config = hostConfig(process.env.BACKEND_URL)
  const legal = LEGAL_PAGES.map((file) => [file, withName(readFileSync(join(web, 'site', file), 'utf8'), process.env.LEGAL_NAME)])
  await import('./build.js')
  const out = join(web, '.vercel/output')
  rmSync(out, { recursive: true, force: true })
  mkdirSync(join(out, 'static'), { recursive: true })
  cpSync(join(web, 'site'), join(out, 'static'), { recursive: true })
  for (const [file, page] of legal) writeFileSync(join(out, 'static', file), page)
  cpSync(join(web, 'dist/story'), join(out, 'static/story'), { recursive: true })
  writeFileSync(join(out, 'config.json'), JSON.stringify(config, null, 2))
  console.log('Written to web/.vercel/output')
}
