import { randomUUID } from 'node:crypto'
import { PlanError, selected } from './curriculum.mjs'

const key = node => JSON.stringify([node.pathId, node.nodeId])

export function syncPaths(course, nodes) {
  if (!Array.isArray(nodes)) throw new PlanError('Missing Learning Paths snapshot.')
  const known = new Map(course.chapters.filter(c => c.node).map(c => [key(c.node), c]))
  const live = []
  const seen = new Set()
  for (const node of nodes) {
    if (!node || ![node.pathId, node.nodeId, node.title, node.goal, node.path, node.module].every(
      s => typeof s === 'string' && s.trim()) || !Array.isArray(node.errors) || !node.sessions ||
      !['in_progress', 'unstarted', 'consolidated'].includes(node.progression) || seen.has(key(node))) {
      throw new PlanError('Invalid Learning Paths node.')
    }
    seen.add(key(node))
    const chapter = known.get(key(node)) ?? { id: randomUUID(), pass: 'Survey', checks: [], evidence: [] }
    Object.assign(chapter, { node, title: node.title, archived: false })
    live.push(chapter)
  }
  // Keep detached records addressable for reviews, gap resolution and relinking.
  const other = course.chapters.filter(c => !c.node || !seen.has(key(c.node)))
  for (const c of other) if (c.node) c.archived = true
  course.chapters = [...live, ...other]
  const active = selected(course)
  if (!active || active.archived) {
    course.active = (live.find(c => c.node.progression === 'in_progress') ??
      live.find(c => c.node.progression === 'unstarted') ?? live[0] ?? active)?.id ?? null
  }
}

export function linkLegacy(course, plan, input) {
  const legacy = selected(course)
  const target = course.chapters.find(c => c.id === input.target)
  if (!legacy || legacy.id !== input.chapter || legacy.node || !target?.node || target.archived ||
      target.evidence.length || target.pass !== 'Survey' || target.legacyTitle) {
    throw new PlanError('Choose an unused Learning Paths node.')
  }
  // Preserve the old record's ID, history and FSRS inputs. Only retire a blank placeholder.
  legacy.legacyTitle = legacy.title
  Object.assign(legacy, { node: target.node, title: target.title, archived: false })
  course.chapters = course.chapters.filter(c => c !== target)
  for (const item of [...plan.full, ...plan.minimum, ...plan.gaps]) {
    if (item.chapterId === target.id) item.chapterId = legacy.id
  }
}

export function assignNodes(tasks, course, date, reviews) {
  const active = selected(course)
  const due = reviews.filter(r => r.available <= date && !tasks.some(t => t.reviewId === r.chapter))
  for (const task of tasks) {
    if (task.status !== 'ready' || task.chapterId || task.gapId || task.rest) continue
    if (['Morning0', 'Evening0', 'minimum'].includes(task.id)) {
      const review = due.shift()
      if (review) Object.assign(task, { chapterId: review.chapter, title: 'Recall · ' + review.title,
        purpose: review.question, reviewId: review.chapter })
      continue
    }
    if (!active?.node || active.archived || task.minutes !== 45) continue
    const practice = task.id.endsWith('3')
    Object.assign(task, { chapterId: active.id, title: task.title + ' · ' + active.title,
      purpose: active.node.goal, kind: practice ? 'practice' : 'teaching', carried: false })
  }
}
