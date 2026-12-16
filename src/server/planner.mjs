import { syncPaths, linkLegacy, assignNodes } from './nodes.mjs'
import { adjust, weekly, chooseLoad } from './weekly.mjs'
import { tagPractice, pendingPractice } from './practice.mjs'
import { reviewQueue } from './retention.mjs'
import { randomUUID } from 'node:crypto'

import { PlanError, required, selected, loadCurriculum, saveCurriculum, changeChapter, chapterView } from './curriculum.mjs'
import { passes } from '../shared/stages.mjs'
export { PlanError }

export function localDate(now = new Date()) {
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')].join('-')
}

function block(name, first, second) {
  return [
    ['Recall without notes', 'Bring earlier learning back to mind.', 10],
    first,
    ['Take a break', 'Step away and rest.', 10],
    second,
    ['Consolidate', 'Summarize what stuck and choose your next step.', 10]
  ].map(([title, purpose, minutes = 45], index) => ({
    id: name + index, block: name, title, purpose, minutes, rest: index === 2, status: 'ready'
  }))
}

function newDay(date, previous, gaps) {
  const morning = block('Morning',
    ['Learn one idea', 'Work through a new concept in your goal.'],
    ['Reconstruct an example', 'Try the example again without looking.'])
  const evening = block('Evening',
    ['Explain the idea', 'Describe why it works in your own words.'],
    ['Apply it independently', 'Solve a fresh problem without help.'])
  const full = [...morning, ...evening]
  schedule({ date, full }, gaps)
  // Carry a single priority into an existing slot. Never accumulate missed hours.
  const missed = previous?.full.find(t => t.minutes === 45 && !t.gapId && ['ready', 'paused'].includes(t.status))
  const free = full.find(t => t.minutes === 45 && !t.gapId)
  if (missed && free) Object.assign(free, { title: missed.title, purpose: missed.purpose, carried: true })
  const minimum = [{ id: 'minimum', block: 'Minimum', title: 'Recall one idea',
    purpose: 'Retrieve one idea from memory and choose the next task.', minutes: 5, status: 'ready' }]
  return { date, mode: 'full', full, minimum, recovery: [] }
}

function schedule(day, gaps) {
  const due = gaps.filter(g => !g.evidence && g.revisit <= day.date)
    .sort((a, b) => Number(b.blocking) - Number(a.blocking) || a.revisit.localeCompare(b.revisit))
  for (const gap of due) {
    if (day.full.some(t => t.gapId === gap.id)) continue
    const slot = day.full.find(t => t.minutes === 45 && t.status === 'ready' && !t.gapId
      && (gap.created < day.date || (gap.block === 'Morning' && t.block === 'Evening')))
    if (slot) Object.assign(slot, { gapId: gap.id, title: gap.action, purpose: gap.missing, carried: false })
  }
}

function guidance(plan, course, summary) {
  const chapter = selected(course)
  // Overlay guidance only on available work. Keep the original day record intact.
  const tasks = plan[plan.mode].map(task => ({ ...task }))
  const work = tasks.find(t => t.minutes === 45 && t.status === 'ready' && !t.gapId && !t.chapterId)
  const assigned = tasks.some(t => t.chapterId === chapter?.id && t.kind && !t.gapId)
  if (chapter && !chapter.archived && work && !assigned) {
    const review = chapter.checks.at(-1)?.status === 'accepted'
    work.review = review
    work.title = review ? 'Review ' + chapter.prerequisite : chapter.pass + ' · ' + chapter.title
    work.purpose = review ? chapter.resource : passes[chapter.pass]
    work.carried = false
    work.chapterId = chapter.id
    if (chapter.node) {
      work.kind = ['Application', 'Integration'].includes(chapter.pass) ? 'practice' : 'teaching'
      work.purpose += ' ' + chapter.node.goal
    }
  }
  assignNodes(tasks, course, plan.date, reviewQueue(course))
  adjust(tasks, summary)
  return tasks
}

function update(day, gaps, input, course, summary) {
  const chapter = selected(course)
  if (input.action === 'mode') {
    if (!['full', 'minimum', 'recovery'].includes(input.mode)) throw new PlanError('Invalid workload.')
    day.mode = input.mode
    return
  }
  const task = day[day.mode].find(t => t.id === input.id)
  if (!task || !['ready', 'paused'].includes(task.status)) throw new PlanError('Task unavailable.')
  const displayed = guidance(day, course, summary).find(t => t.id === task.id)
  Object.assign(task, displayed)
  if (input.action === 'pause' && task.status === 'ready') task.status = 'paused'
  else if (input.action === 'resume' && task.status === 'paused') task.status = 'ready'
  else if (input.action === 'finish') {
    if (task.gapId) {
      const gap = gaps.find(g => g.id === task.gapId)
      gap.evidence = required(input.evidence)
      gap.resolved = day.date
    }
    task.status = 'done'
  } else if (input.action === 'defer' && !task.rest) {
    const { revisit, blocking } = input
    if (typeof revisit !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(revisit)
        || !Number.isFinite(Date.parse(revisit)) || new Date(revisit).toISOString().slice(0, 10) !== revisit
        || revisit < day.date || typeof blocking !== 'boolean') throw new PlanError('Check the revisit date and blocking status.')
    const details = { missing: required(input.missing), importance: required(input.importance),
      action: required(input.next), proof: required(input.proof), blocking, revisit }
    const old = gaps.find(g => g.id === task.gapId)
    if (old) {
      if (revisit === day.date) throw new PlanError('Choose a later date to defer this review again.')
      Object.assign(old, details)
    } else gaps.push({ ...details, chapterId: task.chapterId ?? chapter?.id, id: randomUUID(), created: day.date, block: task.block })
    task.status = 'deferred'
  } else throw new PlanError('Invalid task action.')
}

export function training(db, date, input = null) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = planDay(db, date, input)
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

function planDay(db, date, input) {
  const course = loadCurriculum(db)
  db.exec('CREATE TABLE IF NOT EXISTS training_days (date TEXT PRIMARY KEY, plan TEXT NOT NULL)')
  const last = db.prepare('SELECT plan FROM training_days ORDER BY date DESC LIMIT 1').get()
  const previous = last && JSON.parse(last.plan)
  if (previous?.date > date) throw new PlanError('Check the server clock.')
  const gaps = previous?.gaps.filter(g => !g.evidence) ?? []
  const plan = previous?.date === date ? previous : {
    ...newDay(date, previous, gaps), goal: previous?.goal ?? '', revision: 0, gaps
  }
  if (input?.action === 'syncPaths') {
    const before = JSON.stringify(course)
    syncPaths(course, input.nodes)
    if (JSON.stringify(course) !== before) {
      saveCurriculum(db, course)
      plan.revision++
    }
  } else if (input !== null) {
    if (input?.date !== date || input.revision !== plan.revision) throw new PlanError('Plan changed. Refresh Today.')
    if (input.action === 'goal' && !plan.goal) plan.goal = required(input.goal)
    else if (!plan.goal && !selected(course)) throw new PlanError('Set a goal first.')
    else if (input.action === 'energy') {
      if (!['tired', 'normal', 'fresh'].includes(input.energy)) throw new PlanError('Invalid energy level.')
      plan.energy = input.energy
    } else if (['mode', 'pause', 'resume', 'finish', 'defer'].includes(input.action)) {
      update(plan, plan.gaps, input, course, weekly(db, plan, course))
    } else {
      if (input.action === 'link') linkLegacy(course, plan, input)
      else if (input.action === 'load') chooseLoad(db, plan, course, input)
      else if (input.action === 'tag') tagPractice(db, course, input, date)
      else {
        if (input.action === 'retrieve') {
          const displayed = guidance(plan, course, weekly(db, plan, course))
          const review = displayed.find(t => t.reviewId === input.chapter && ['ready', 'paused'].includes(t.status))
          if (review) Object.assign(plan[plan.mode].find(t => t.id === review.id), review)
        }
        changeChapter(course, input, date)
        if (['retrieve', 'snooze'].includes(input.action)) {
          for (const task of [...plan.full, ...plan.minimum]) {
            if (task.reviewId === input.chapter && ['ready', 'paused'].includes(task.status)) {
              task.status = input.action === 'retrieve' ? 'done' : 'deferred'
            }
          }
        }
      }
      saveCurriculum(db, course)
    }
    plan.revision++
  }
  schedule(plan, plan.gaps)
  if (input !== null || previous?.date !== date) {
    db.prepare('INSERT OR REPLACE INTO training_days VALUES (?, ?)').run(date, JSON.stringify(plan))
  }
  const summary = weekly(db, plan, course)
  const tasks = guidance(plan, course, summary)
  const pending = tasks.filter(t => ['ready', 'paused'].includes(t.status))
  return { weekly: summary, ...chapterView(course), practice: pendingPractice(db, course), reviews: reviewQueue(course), date, revision: plan.revision, goal: plan.goal || selected(course)?.node?.path || '', mode: plan.mode, gaps: plan.gaps,
    tasks, next: pending.find(t => t.status === 'ready')?.id ?? pending[0]?.id,
    remaining: pending.reduce((sum, t) => sum + t.minutes, 0) }
}
