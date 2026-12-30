// npm run build: the story of the web Recap, from the app's own screens, into dist/story/.
// manifest.json says which files the landing page loads once a wallet is sent (site/js/site.js).
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import './link.js'

const web = join(import.meta.dirname, '..')
const raw = join(web, 'dist/raw')
const next = join(web, 'dist/next')
const out = join(web, 'dist/story')
rmSync(raw, { recursive: true, force: true })
rmSync(next, { recursive: true, force: true })

// No key is needed to build, so none is passed on: whatever the shell knows stays out of the files.
const env = Object.fromEntries(['PATH', 'HOME', 'TMPDIR', 'LANG'].flatMap((name) => (process.env[name] ? [[name, process.env[name]]] : [])))
execFileSync(join(web, 'node_modules/.bin/expo'), ['export', '-p', 'web', '--output-dir', 'dist/raw', ...(process.argv.includes('--clear') ? ['--clear'] : [])], {
  cwd: web,
  stdio: 'inherit',
  env: { ...env, NODE_ENV: 'production', EXPO_NO_TELEMETRY: '1', EXPO_NO_DOTENV: '1', CI: '1' },
})

mkdirSync(next, { recursive: true })
const hashed = (name, ext, content) => {
  const file = `${name}-${createHash('sha256').update(content).digest('hex').slice(0, 12)}.${ext}`
  writeFileSync(join(next, file), content)
  return `/story/${file}`
}
const scripts = join(raw, '_expo/static/js/web')
const files = readdirSync(scripts).filter((file) => file.endsWith('.js'))
if (files.length !== 1) throw new Error(`One script expected, got ${files.length}`)
const manifest = {
  script: hashed('story', 'js', readFileSync(join(scripts, files[0]))),
  style: hashed('story', 'css', readFileSync(join(web, 'story/story.css'))),
}
if (existsSync(join(raw, 'assets'))) cpSync(join(raw, 'assets'), join(next, 'assets'), { recursive: true })
writeFileSync(join(next, 'manifest.json'), JSON.stringify(manifest))
rmSync(out, { recursive: true, force: true })
renameSync(next, out)
rmSync(raw, { recursive: true, force: true })
console.log(manifest)
