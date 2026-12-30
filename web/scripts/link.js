// The story is built from the app's own screens, so it uses the app's own packages: web/node_modules
// is a link to mobile/node_modules (run npm install in mobile/ first). Nothing is installed here.
import { existsSync, lstatSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'

const web = join(import.meta.dirname, '..')
const link = join(web, 'node_modules')
if (!existsSync(join(web, '../mobile/node_modules'))) {
  console.error('Run npm install in mobile/ first.')
  process.exit(1)
}
if (!lstatSync(link, { throwIfNoEntry: false })) symlinkSync('../mobile/node_modules', link, 'dir')
