import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { training, PlanError } from '../src/server/planner.mjs'
import { scheduleFor } from '../src/server/retention.mjs'
import { practiceGrade } from '../src/server/practice.mjs'

function setup(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  let date = '2026-12-01'
  function send(action, data = {}) {
    const p = training(db, date)
    return training(db, date, { action, date, revision: p.revision, chapter: p.chapter?.id, ...data })
  }
  send('goal', { goal: 'Math' })
  send('chapter', { title: 'Limits', prerequisite: 'Algebra', prompt: 'Factor a polynomial' })
  return { send, on(day) { date = day; return training(db, date) } }
}
const recall = { skill: 'Recall', concept: true, outcome: 'Demonstrated', task: 'Define a limit', answer: 'Approach a value' }

test('untagged facts and deliberate skips have no effect on FSRS', t => {
  const { send, on } = setup(t)
  assert.equal(send('assess', { ...recall, concept: false }).reviews.length, 0)
  assert.throws(() => send('assess', { ...recall, skill: 'Transfer' }), PlanError)
  const [first] = send('assess', recall).reviews
  assert.notEqual(first.question, recall.task)
  assert.throws(() => send('retrieve', recall), PlanError)
  on(first.due)
  const [later] = send('snooze').reviews
  assert.ok(later.available > first.due)
  assert.deepEqual({ ...later, available: first.available }, first)
  assert.deepEqual(on(later.available).reviews[0], later)
  const reviewed = send('retrieve', { answer: 'I used a hint', outcome: 'Assisted' })
  assert.notEqual(reviewed.reviews[0].question, first.question)
  assert.equal(reviewed.chapter.evidence.at(-1).task, first.question)
  assert.equal(reviewed.chapter.evidence.at(-1).outcome, 'Assisted')
})

test('correcting an early grade replays later evidence without changing answers', t => {
  const { send, on } = setup(t)
  const [first] = send('assess', { ...recall, outcome: 'Failed' }).reviews
  on(first.due)
  const before = send('retrieve', { outcome: 'Demonstrated', answer: 'Retrieved unaided' })
  const repaired = send('correct', { index: 0, outcome: 'Demonstrated', reason: 'Answer was equivalent' })
  assert.equal(repaired.chapter.evidence[0].corrections[0].previous, 'Failed')
  assert.equal(repaired.chapter.evidence[0].answer, recall.answer)
  assert.deepEqual(repaired.chapter.evidence[1], before.chapter.evidence[1])
  assert.notEqual(repaired.reviews[0].stability, before.reviews[0].stability)
  assert.notEqual(repaired.reviews[0].due, before.reviews[0].due)
  const expected = structuredClone(before.chapter)
  expected.evidence[0].outcome = 'Demonstrated'
  assert.deepEqual(repaired.reviews[0], scheduleFor(expected))
})

test('host grading separates hints, abandonment and retrieval failure', () => {
  assert.equal(practiceGrade({ outcome: 'solved', rung: null }), 'Demonstrated')
  assert.equal(practiceGrade({ outcome: 'solved', rung: 'R1' }), 'Assisted')
  assert.equal(practiceGrade({ outcome: 'solvedWithHints', rung: null }), 'Assisted')
  assert.equal(practiceGrade({ outcome: 'movedOn' }), 'Deferred')
  assert.equal(practiceGrade({ outcome: 'surrendered' }), 'Failed')
})
