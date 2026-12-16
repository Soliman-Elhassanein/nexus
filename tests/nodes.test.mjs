import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { training, PlanError } from '../src/server/planner.mjs'

const a = { pathId: 'p', nodeId: '1', path: 'Math', module: 'Calculus', title: 'Limits',
  goal: 'Explain limits', progression: 'unstarted', sessions: {}, errors: [] }
const b = { ...a, pathId: 'q', path: 'Physics', progression: 'in_progress' }
const recall = { skill: 'Recall', concept: true, task: 'Define', answer: 'Approach', outcome: 'Demonstrated' }
function setup(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  let date = '2026-12-01'
  function send(action, data = {}) {
    const p = training(db, date)
    return training(db, date, { date, revision: p.revision, chapter: p.chapter?.id, action, ...data })
  }
  return { send, sync: (...nodes) => send('syncPaths', { nodes }),
    day: next => training(db, date = next) }
}

test('native identity survives renames, reordering, archival and restoration without inferring mastery', t => {
  const { send, sync } = setup(t)
  const first = sync(a, b)
  assert.equal(first.goal, 'Physics')
  assert.equal(first.revision, sync(a, b).revision)
  const id = first.chapter.id
  send('pass', { pass: 'Application' })
  const next = sync({ ...b, title: 'New name', progression: 'consolidated' }, a)
  assert.equal(next.chapter.id, id)
  assert.equal(next.chapter.pass, 'Application')
  assert.equal(next.tasks[1].kind, 'practice')
  assert.equal(next.chapter.evidence.length, 0)
  assert.throws(() => sync(a, a), PlanError)
  const other = sync(a)
  assert.equal(other.chapter.pass, 'Survey')
  assert.equal(other.chapters.find(c => c.id === id).archived, true)
  sync(b, a)
  assert.equal(send('select', { chapter: id }).chapter.pass, 'Application')
})

test('legacy history binds only to an explicitly selected empty node and retains reviews and gaps', t => {
  const { send, sync, day } = setup(t)
  send('goal', { goal: 'Existing goal' })
  const legacy = send('chapter', { title: a.title, prerequisite: 'Algebra', prompt: 'Simplify' }).chapter
  send('pass', { pass: 'Understanding' })
  const saved = send('assess', recall)
  send('defer', { id: 'Morning1', missing: 'Proof', importance: 'Basis', next: 'Try proof',
    proof: 'Rebuild', revisit: saved.date, blocking: true })
  const plan = sync(a, b)
  assert.equal(plan.chapter.id, legacy.id)
  const [left, right] = plan.chapters
  send('select', { chapter: left.id })
  send('assess', recall)
  send('select', { chapter: legacy.id })
  assert.throws(() => send('link', { target: left.id }), PlanError)
  send('link', { target: right.id })
  const linked = sync(a, b)
  assert.equal(linked.chapters.length, 2)
  assert.equal(linked.chapter.node.pathId, b.pathId)
  assert.equal(linked.chapter.id, legacy.id)
  assert.equal(linked.chapter.pass, 'Understanding')
  assert.deepEqual(linked.chapter.evidence, saved.chapter.evidence)
  assert.equal(linked.gaps[0].chapterId, legacy.id)
  assert.deepEqual(linked.reviews.find(r => r.chapter === legacy.id), saved.reviews[0])
  const due = day(saved.reviews[0].due)
  assert.equal(due.tasks[1].title, 'Try proof')
  assert.equal(due.tasks.filter(t => t.reviewId).length, 2)
  assert.equal(due.remaining, 240)
  assert.equal(send('mode', { mode: 'recovery' }).tasks.length, 0)
})
