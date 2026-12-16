import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { training, PlanError, localDate } from '../src/server/planner.mjs'

const today = '2026-12-15'
const gap = {
  missing: 'Why multiply rates?', importance: 'Composition', blocking: false,
  next: 'Draw two rates', proof: 'Derive the rule unaided', revisit: today
}
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'nexus-day-'))
  const file = join(root, 'test.db')
  let db = new DatabaseSync(file)
  t.after(() => { db.close(); rmSync(root, { recursive: true }) })
  let current = training(db, today)
  function send(action, id, data) {
    current = training(db, current.date, { date: current.date, revision: current.revision, action, id, ...data })
    return current
  }
  send('goal', null, { goal: 'Chain rule' })
  return {
    send,
    read(date = today) { return current = training(db, date) },
    restart() { db.close(); db = new DatabaseSync(file) }
  }
}

test('two hours per block, a deferral takes an evening slot and survives restart', t => {
  const { read, send, restart } = fixture(t)
  assert.deepEqual(read().tasks.map(t => t.minutes), [10,45,10,45,10,10,45,10,45,10])
  send('finish', 'Morning0')
  const paused = send('pause', 'Morning1')
  assert.equal(paused.tasks[1].status, 'paused')
  send('resume', 'Morning1')
  send('defer', 'Morning1', gap)
  restart()
  const plan = read()
  assert.equal(plan.goal, 'Chain rule')
  assert.equal(plan.remaining, 185)
  assert.equal(plan.tasks[0].status, 'done')
  assert.equal(plan.tasks[6].title, gap.next)
  assert.equal(plan.tasks[6].gapId, plan.gaps[0].id)
  assert.throws(() => send('finish', 'Evening1'), PlanError)
  const resolved = send('finish', 'Evening1', { evidence: 'Derived from the diagram' })
  assert.equal(resolved.gaps[0].evidence, 'Derived from the diagram')
  assert.equal(read('2026-12-16').gaps.length, 0)
})

test('missed evening and several days away never stack hours', t => {
  const { send, read } = fixture(t)
  for (const i of [0, 2, 3, 4]) send('finish', 'Morning' + i)
  send('defer', 'Morning1', gap)
  const next = read('2026-12-19')
  assert.equal(next.tasks.length, 10)
  assert.equal(next.remaining, 240)
  assert.equal(next.tasks[1].title, gap.next)
  assert.equal(next.gaps.length, 1)
  assert.equal(send('mode', null, { mode: 'minimum' }).remaining, 5)
  assert.equal(send('mode', null, { mode: 'recovery' }).remaining, 0)
  assert.equal(read('2026-12-20').tasks[1].title, gap.next)
})

test('completed tasks stay complete when the workload changes', t => {
  const { send, read } = fixture(t)
  for (const task of read().tasks) send('finish', task.id)
  send('mode', null, { mode: 'minimum' })
  send('finish', 'minimum')
  const done = send('mode', null, { mode: 'full' })
  assert.equal(done.remaining, 0)
  assert.equal(done.next, undefined)
  assert.throws(() => send('defer', 'Morning1', gap), PlanError)
})

test('future gaps wait and blocking gaps get the earliest slot', t => {
  const { send, read } = fixture(t)
  send('defer', 'Morning1', { ...gap, revisit: '2026-12-17' })
  send('defer', 'Morning3', { ...gap, next: 'Prerequisite', blocking: true, revisit: '2026-12-17' })
  assert.ok(!read('2026-12-16').tasks.some(t => t.gapId))
  const next = read('2026-12-17')
  assert.equal(next.tasks[1].title, 'Prerequisite')
  assert.equal(next.tasks[3].title, gap.next)
})

test('stale edits, invalid dates, missing evidence and unknown modes leave state intact', t => {
  const { read, send } = fixture(t)
  const before = read()
  for (const patch of [{ revision: 0 }, { revisit: '2027-02-29' }, { revisit: '2026-12-14' },
    { proof: ' ' }, { blocking: 1 }, { date: '2026-12-14' }]) {
    assert.throws(() => send('defer', 'Morning1', { ...gap, ...patch }), PlanError)
  }
  assert.throws(() => send('mode', null, { mode: 'unknown' }), PlanError)
  assert.deepEqual(read(), before)
  assert.equal(localDate(new Date(2027, 0, 1, 0, 1)), '2027-01-01')
})

test('a second deferral updates the gap once and waits for its new date', t => {
  const { send, read } = fixture(t)
  const first = send('defer', 'Morning1', gap)
  assert.throws(() => send('defer', 'Evening1', gap), PlanError)
  send('defer', 'Evening1', { ...gap, next: 'Check prerequisites', revisit: '2026-12-17' })
  assert.equal(read('2026-12-16').gaps.length, 1)
  const next = read('2026-12-17')
  assert.equal(next.tasks[1].gapId, first.gaps[0].id)
  assert.equal(next.tasks[1].title, 'Check prerequisites')
})
