// Build into a new directory so an installed Learning Paths profile stays untouched.
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const [source, output] = process.argv.slice(2)
if (!source || !output) throw Error('Usage: node scripts/build-plugin.mjs <Learning Paths checkout> <new dist directory>')
const plugin = path.resolve(import.meta.dirname, '../src/plugin')
const lp = path.resolve(source)
const { build } = createRequire(path.join(lp, 'package.json'))('esbuild')
const manifest = JSON.parse(fs.readFileSync(path.join(lp, 'dist/manifest.json')))
fs.mkdirSync(output)
for (const file of ['styles.css', 'backend.cjs']) fs.copyFileSync(path.join(lp, 'dist', file), path.join(output, file))
fs.copyFileSync(path.join(lp, 'LICENSE'), path.join(output, 'LICENSE'))
fs.copyFileSync(path.join(plugin, 'adapter.cjs'), path.join(output, 'adapter.cjs'))
await build({
  entryPoints: [path.join(plugin, 'today.mjs')],
  alias: { 'native-launcher': path.join(lp, 'src/session-launcher.ts'), 'learning-path': path.join(lp, 'src/main.ts') },
  bundle: true, format: 'esm', platform: 'browser', outfile: path.join(output, 'main.js')
})
fs.appendFileSync(path.join(output, 'styles.css'), fs.readFileSync(path.join(plugin, 'today.css')))
fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify({ ...manifest, backend: 'adapter.cjs' }))
