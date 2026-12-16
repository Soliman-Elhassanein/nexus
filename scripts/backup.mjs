import { DatabaseSync } from 'node:sqlite'
import { existsSync, linkSync, mkdtempSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'

const [mode, source, target] = process.argv.slice(2)
if (!['export', 'restore'].includes(mode) || !source || !target) {
  throw Error('Usage: node scripts/backup.mjs export|restore source.sqlite new-file.sqlite')
}
if (existsSync(target)) throw Error('Choose a new destination. Existing files are never replaced.')
process.umask(0o077)
const db = new DatabaseSync(source, { readOnly: true })
const tmp = mkdtempSync(join(dirname(target), '.nexus-'))
try {
  if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw Error('Integrity check failed')
  db.prepare('SELECT id, concept, evidence FROM attempts LIMIT 1').get()
  const snapshot = join(tmp, 'snapshot.sqlite')
  db.prepare('VACUUM INTO ?').run(snapshot)
  linkSync(snapshot, target)
  console.log(mode === 'restore' ? 'Restored Nexus database.' : 'Exported Nexus database.')
} finally {
  db.close()
  rmSync(tmp, { recursive: true })
}
