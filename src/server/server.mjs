import { practiceGrade } from './practice.mjs'
import { loadCurriculum } from './curriculum.mjs'
import { training, localDate, PlanError } from './planner.mjs'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'

const { NEXUS_TOKEN, NEXUS_DB, NEXUS_PORT = '47831' } = process.env
if (!NEXUS_TOKEN || !NEXUS_DB) throw Error('Set NEXUS_TOKEN and NEXUS_DB')
process.umask(0o077)
const db = new DatabaseSync(NEXUS_DB)
db.exec('CREATE TABLE IF NOT EXISTS attempts (id TEXT PRIMARY KEY, concept TEXT NOT NULL, evidence TEXT NOT NULL)')
const lookup = db.prepare('SELECT evidence FROM attempts WHERE id = ?')
const insert = db.prepare('INSERT INTO attempts VALUES (?, ?, ?)')
const history = db.prepare('SELECT * FROM attempts WHERE concept = ? ORDER BY rowid')
const id = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex')
const nonempty = s => typeof s === 'string' && s.trim().length > 0

function record(body, reply) {
  const { pathId, nodeId, chatId, problemId, question, answers, outcome, rung, verdict } = body ?? {}
  if (![pathId, nodeId, chatId, problemId, question, verdict].every(nonempty)
      || !Array.isArray(answers) || !answers.length || !answers.every(nonempty)
      || !['solved', 'solvedWithHints', 'movedOn', 'surrendered'].includes(outcome)
      || !(rung === null || (typeof rung === 'string' && /^R[0-5]$/.test(rung)))) {
    return reply(422, { error: 'Invalid attempt' })
  }
  const concept = id('concept', pathId, nodeId)
  const activity = id('practice', chatId, problemId)
  const evidence = JSON.stringify({ pathId, nodeId, chatId, problemId, question, answers, outcome, rung, verdict })
  const previous = lookup.get(activity)
  if (previous && previous.evidence !== evidence) return reply(409, { error: 'Attempt changed' })
  if (!previous) insert.run(activity, concept, evidence)
  reply(previous ? 200 : 201, { concept, activity, duplicate: !!previous })
}

function progress(concept, reply) {
  const attempts = history.all(concept).map(row => ({ activity: row.id, ...JSON.parse(row.evidence) }))
  const grades = new Map(loadCurriculum(db).chapters.flatMap(c =>
    c.evidence.filter(e => e.activity).map(e => [e.activity, e.outcome])))
  for (const attempt of attempts) attempt.grade = grades.get(attempt.activity) ?? practiceGrade(attempt)
  const last = attempts.at(-1)
  if (!last) return reply(404, { error: 'Unknown concept' })
  const independent = last.grade === 'Demonstrated'
  const next = {
    task: independent ? 'Explain the solution in your own words' : 'Retry the problem without hints',
    reason: independent ? 'Graded as independent. Check the explanation separately.'
      : 'The last attempt did not establish independent success.',
    basedOn: last.activity
  }
  reply(200, { concept, count: attempts.length, attempts, next })
}

createServer(async (req, res) => {
  function reply(status, data) {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(data))
  }
  if (req.headers.authorization !== 'Bearer ' + NEXUS_TOKEN) return reply(401, { error: 'Unauthorized' })
  try {
    if (req.method === 'GET' && req.url === '/today') return reply(200, training(db, localDate()))
    const match = /^\/progress\/([a-f0-9]{64})$/.exec(req.url)
    if (req.method === 'GET' && match) return progress(match[1], reply)
    if (req.method !== 'POST' || !['/attempts', '/today'].includes(req.url)) return reply(404, { error: 'Unknown route' })
    const chunks = []
    let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > (req.url === '/today' ? 8388608 : 65536)) return reply(413, { error: 'Request too large' })
      chunks.push(chunk)
    }
    const body = JSON.parse(Buffer.concat(chunks).toString())
    if (req.url === '/today') return reply(200, training(db, localDate(), body ?? {}))
    record(body, reply)
  } catch (error) {
    if (error instanceof PlanError) return reply(422, { error: error.message })
    if (error instanceof SyntaxError) return reply(400, { error: 'Invalid JSON' })
    console.error(error.message)
    reply(500, { error: 'Could not process request' })
  }
}).listen(Number(NEXUS_PORT), '127.0.0.1', function () {
  console.log('Nexus listening on ' + this.address().port)
})
