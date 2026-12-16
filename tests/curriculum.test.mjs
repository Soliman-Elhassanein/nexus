import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { training, PlanError } from '../src/server/planner.mjs'

const date = '2026-12-15'
const chain = { title: 'Chain rule', prerequisite: 'Function composition',
  prompt: 'Compose f and g', resource: 'Lesson on nested functions' }
const recall = { skill: 'Recall', outcome: 'Demonstrated', task: 'State the rule', answer: "f'(g(x)) g'(x)" }

function setup(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  function send(action, data = {}, when = date) {
    const plan = training(db, when)
    return training(db, when, { action, date: when, revision: plan.revision, chapter: plan.chapter?.id, ...data })
  }
  send('goal', { goal: 'Calculus' })
  const first = send('chapter', chain).chapter.id
  return { send, first, read: when => training(db, when ?? date) }
}

test('recall survives deferral, another chapter, a prerequisite lesson and proof resolution', t => {
  const { send, first, read } = setup(t)
  send('pass', { pass: 'Acquisition' })
  send('assess', recall)
  send('defer', { id: 'Morning1', missing: 'Derivation', importance: 'Why multiply?',
    next: 'Derive the chain rule', proof: 'Reconstruct it', blocking: false, revisit: date })
  send('chapter', { title: 'Limits', prerequisite: 'Algebra', prompt: 'Factor x²-1' })
  send('pass', { pass: 'Integration' })
  const other = send('finish', { id: 'Morning3' })
  assert.equal(other.tasks[3].title, 'Integration · Limits')
  assert.equal(other.tasks[6].title, 'Derive the chain rule')
  assert.equal(other.gaps[0].chapterId, first)
  assert.ok(other.chapter.judgments.every(j => j.outcome === 'Untested'))
  const back = send('select', { chapter: first })
  assert.equal(back.chapter.pass, 'Acquisition')
  assert.equal(back.chapters[1].pass, 'Integration')
  const suggested = send('placement', { answer: 'Mixed up the order', result: 'Needed help' })
  assert.equal(suggested.chapter.checks[0].status, 'suggested')
  const review = send('decide', { decision: 'accepted' })
  assert.equal(review.tasks[8].purpose, chain.resource)
  assert.equal(review.remaining, back.remaining)
  send('review', { evidence: 'Substituted the inner function into the outer one' })
  send('pass', { pass: 'Understanding' })
  const done = send('finish', { id: 'Evening1', evidence: 'Reconstructed the derivative using increments.' })
  assert.equal(done.chapter.judgments[0].outcome, 'Demonstrated')
  assert.equal(done.chapter.judgments[1].outcome, 'Untested')
  const tomorrow = read('2026-12-16')
  assert.equal(tomorrow.chapter.evidence[0].answer, recall.answer)
  assert.equal(tomorrow.chapter.checks[0].status, 'reviewed')
  assert.equal(tomorrow.gaps.length, 0)
})

test('self-assessments link to their own evidence with independent outcomes', t => {
  const { send } = setup(t)
  send('assess', recall)
  send('assess', { ...recall, skill: 'Explanation', outcome: 'Failed', answer: 'Stuck at the limit' })
  send('assess', { ...recall, skill: 'Independent application', outcome: 'Assisted' })
  const { chapter } = send('assess', { ...recall, skill: 'Explanation', answer: 'Used increments' })
  assert.deepEqual(chapter.judgments.map(j => j.index), [0, 3, 2, -1])
  assert.equal(chapter.evidence[1].outcome, 'Failed')
  assert.equal(chapter.judgments[3].outcome, 'Untested')
})

test('dismissal, retesting and invalid actions preserve earlier evidence', t => {
  const { send, read } = setup(t)
  send('placement', { answer: 'Unsure', result: 'Could not solve' })
  send('decide', { decision: 'dismissed' })
  const before = send('placement', { answer: 'f(g(x))', result: 'Independent' })
  assert.deepEqual(before.chapter.checks.map(c => c.status), ['dismissed', 'ready'])
  for (const [action, patch] of [['pass', { pass: 'Mastery' }], ['select', { chapter: 'bad' }],
    ['assess', { ...recall, answer: '' }], ['assess', { ...recall, skill: 'Confidence' }],
    ['review', { evidence: 'No review' }], ['chapter', chain]]) {
    assert.throws(() => send(action, patch), PlanError)
    assert.deepEqual(read(), before)
  }
})
