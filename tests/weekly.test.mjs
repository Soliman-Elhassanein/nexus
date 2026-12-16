import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { training, PlanError } from '../src/server/planner.mjs'

function week(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  let date = '2026-12-01'
  function send(action, fields) {
    const plan = training(db, date)
    return training(db, date, { date, action, revision: plan.revision, chapter: plan.chapter?.id, ...fields })
  }
  send('goal', { goal: 'Calculus' })
  send('chapter', { title: 'Chain rule', prerequisite: 'Composition', prompt: 'Compose two functions' })
  return { send, day(d) { date = '2026-12-' + String(d).padStart(2, '0'); return training(db, date) } }
}
const evidence = { task: 'Use the rule', answer: 'Worked independently', skill: 'Independent application', outcome: 'Demonstrated' }

test('fatigue justifies lighter acquisition, subject to override and expiry', t => {
  const { day, send } = week(t)
  send('energy', { energy: 'tired' })
  day(2)
  const proposed = send('energy', { energy: 'tired' })
  assert.equal(proposed.weekly.suggestion.mode, 'lighter')
  assert.match(proposed.weekly.suggestion.reason, /2 days/)
  assert.equal(proposed.remaining, 240)
  const light = send('load', { mode: 'lighter' })
  assert.equal(light.remaining, 160)
  assert.match(light.tasks[1].title, /Consolidate/)
  assert.equal(send('load', { mode: 'steady' }).remaining, 240)
  assert.equal(send('load', { mode: 'lighter' }).weekly.comparison.suggested, 'lighter')
  day(3)
  const later = send('assess', evidence)
  assert.deepEqual(later.weekly.comparison.after, { independent: 1, total: 1 })
  assert.equal(day(8).remaining, 160)
  const expired = day(9)
  assert.equal(expired.remaining, 240)
  assert.equal(expired.weekly.comparison.active, false)
  assert.equal(expired.weekly.stats.tired, 0)
  assert.throws(() => send('energy', { energy: 'extreme' }), PlanError)
  assert.throws(() => send('load', { mode: 'extreme' }), PlanError)
})

test('placement detour follows the missing prerequisite and respects dismissal', t => {
  const { send } = week(t)
  const review = send('placement', { answer: 'Reversed the order', result: 'Needed help' })
  assert.equal(review.weekly.suggestion.mode, 'prerequisite')
  assert.match(review.weekly.suggestion.reason, /Composition/)
  const plan = send('load', { mode: 'prerequisite' })
  assert.match(plan.tasks[1].title, /Composition/)
  assert.equal(send('decide', { decision: 'dismissed' }).weekly.suggestion.mode, 'steady')
})

test('challenge needs sustained performance with delayed recall and does not extend the day', t => {
  const { day, send } = week(t)
  send('assess', { ...evidence, skill: 'Recall', concept: true })
  send('assess', evidence)
  day(2)
  send('assess', { ...evidence, skill: 'Explanation' })
  const before = send('assess', evidence)
  assert.equal(before.weekly.suggestion.mode, 'steady')
  day(4)
  const after = send('retrieve', evidence)
  assert.equal(after.weekly.suggestion.mode, 'challenge')
  assert.equal(after.weekly.stats.active, 3)
  assert.deepEqual(after.weekly.stats.covered, ['Chain rule'])
  assert.equal(after.weekly.stats.delayed.independent, 1)
  assert.equal(after.weekly.stats.explanation.independent, 1)
  const plan = send('load', { mode: 'challenge' })
  assert.equal(plan.tasks.reduce((sum, task) => sum + task.minutes, 0), 240)
  assert.equal(plan.tasks[0].status, 'done')
  assert.equal(plan.remaining, 230)
  assert.match(plan.tasks[8].title, /unfamiliar/)
  const done = send('finish', { id: 'Evening3' })
  assert.equal(done.tasks.filter(t => t.adjustment === 'challenge').length, 1)
  day(5)
  const later = send('assess', { ...evidence, outcome: 'Assisted' })
  assert.deepEqual(later.weekly.comparison.before, { independent: 5, total: 5 })
  assert.deepEqual(later.weekly.comparison.after, { independent: 0, total: 1 })
})

test('two blockers protect time for review and preserve the evening gaps', t => {
  const { send } = week(t)
  for (const id of ['Morning1', 'Morning3']) {
    send('defer', { id, missing: 'Prerequisite', importance: 'Needed', next: 'Review',
      proof: 'Recall', blocking: true, revisit: '2026-12-01' })
  }
  const plan = send('load', { mode: 'lighter' })
  assert.equal(plan.weekly.suggestion.mode, 'lighter')
  assert.equal(plan.weekly.stats.blocking, 2)
  assert.equal(plan.tasks.filter(t => t.gapId).length, 2)
  assert.equal(send('mode', { mode: 'recovery' }).remaining, 0)
})
