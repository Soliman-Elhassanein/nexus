import { PlanError } from './curriculum.mjs'

function shift(day, days) {
  return new Date(Date.parse(day) + days * 86400000).toISOString().slice(0, 10)
}

function score(entries) {
  return { independent: entries.filter(e => e.outcome === 'Demonstrated').length, total: entries.length }
}

function recommend(stats, prerequisite) {
  if (stats.tired >= 2 || stats.blocking >= 2 || stats.gaps >= 4) {
    return { mode: 'lighter', reason: stats.tired >= 2
      ? 'Fatigue affected ' + stats.tired + ' days. Shorten work periods and consolidate earlier material.'
      : stats.gaps + ' gaps remain open, including ' + stats.blocking + ' blockers. Make room for review.' }
  }
  if (prerequisite || stats.blocking) {
    return { mode: 'prerequisite', reason: prerequisite
      ? 'Placement showed difficulty with ' + prerequisite.prerequisite + '. Revisit it before advancing.'
      : 'An unresolved gap blocks progress. Work through its prerequisite first.' }
  }
  const { independent, total } = stats.performance
  if (stats.active >= 3 && stats.practiceDays >= 3 && total >= 5 && independent / total >= 0.8 &&
      stats.application.independent >= 2 && stats.delayed.independent >= 1) {
    return { mode: 'challenge', reason: independent + ' of ' + total + ' checks were independent over ' +
      stats.practiceDays + ' days, including delayed recall and application. Try one unfamiliar problem.' }
  }
  return { mode: 'steady', reason: 'Keep the current load. Build evidence across several days with delayed recall and independent application.' }
}

export function weekly(db, plan, course) {
  const start = shift(plan.date, -6)
  const days = db.prepare('SELECT plan FROM training_days WHERE date >= ? AND date < ?')
    .all(start, plan.date).map(row => JSON.parse(row.plan)).concat(plan)
  const evidence = course.chapters.flatMap(c => c.evidence)
  const recent = evidence.filter(e => e.date >= start && e.date <= plan.date)
  const active = days.filter(d => [...d.full, ...d.minimum].some(t => !t.rest && t.status === 'done') ||
    recent.some(e => e.date === d.date)).length
  const open = plan.gaps.filter(g => !g.evidence)
  const stats = {
    active, tired: days.filter(d => d.energy === 'tired').length,
    covered: course.chapters.filter(c => c.evidence.length && c.evidence[0].date >= start).map(c => c.title),
    delayed: score(recent.filter(e => e.delayed)),
    explanation: score(recent.filter(e => e.skill === 'Explanation')),
    application: score(recent.filter(e => e.skill === 'Independent application')),
    transfer: score(recent.filter(e => e.skill === 'Transfer')),
    performance: score(recent), practiceDays: new Set(recent.map(e => e.date)).size,
    gaps: open.length, blocking: open.filter(g => g.blocking).length
  }
  const prerequisite = course.chapters.find(c => ['suggested', 'accepted'].includes(c.checks.at(-1)?.status))
  const blocker = open.find(g => g.blocking)
  const focus = prerequisite ? { title: prerequisite.prerequisite, purpose: prerequisite.resource, chapterId: prerequisite.id }
    : blocker && { title: blocker.missing, purpose: blocker.action, chapterId: blocker.chapterId }
  const decision = course.decision
  const comparison = decision && {
    ...decision, active: decision.until >= plan.date,
    after: score(evidence.filter(e => e.date > decision.date && e.date <= decision.until))
  }
  return { start, energy: plan.energy, stats, focus, suggestion: recommend(stats, prerequisite), comparison }
}

export function chooseLoad(db, plan, course, input) {
  const { stats, suggestion } = weekly(db, plan, course)
  if (!['steady', 'lighter', 'prerequisite', 'challenge'].includes(input.mode)) {
    throw new PlanError('Unknown training load.')
  }
  course.decision = { mode: input.mode, date: plan.date, until: shift(plan.date, 6),
    suggested: suggestion.mode, reason: suggestion.reason, before: stats.performance }
}

export function adjust(tasks, summary) {
  if (!summary.comparison?.active) return
  const { mode } = summary.comparison
  const available = tasks.filter(t => t.status === 'ready' && t.minutes === 45 && !t.gapId)
  if (mode === 'lighter') {
    for (const task of available) task.minutes = 25
  }
  if (tasks.some(t => t.adjustment === mode)) return
  const work = available.find(t => !t.review)
  if (!work) return
  if (mode === 'lighter') {
    work.adjustment = mode
    work.title = 'Consolidate previous learning'
    work.purpose = 'Revisit an earlier example instead of starting new material.'
  }
  if (mode === 'prerequisite') {
    if (available.some(t => t.review)) return
    work.adjustment = mode
    const focus = summary.focus
    work.title = focus ? 'Prerequisite · ' + focus.title : 'Check prerequisites'
    work.purpose = focus?.purpose ?? 'Identify the first missing step and work a simpler example.'
    work.chapterId = focus?.chapterId ?? work.chapterId
  }
  if (mode === 'challenge') {
    const target = available.findLast(t => !t.review)
    target.adjustment = mode
    target.title = 'Try an unfamiliar problem'
    target.purpose = 'Choose a new context and solve it without method cues. Record transfer evidence.'
  }
}
