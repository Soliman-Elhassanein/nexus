import { PlanError, selected } from './curriculum.mjs'

export function practiceGrade(entry) {
  if (entry.outcome === 'movedOn') return 'Deferred'
  if (entry.outcome === 'surrendered') return 'Failed'
  if (entry.outcome === 'solvedWithHints' || entry.rung !== null) return 'Assisted'
  return 'Demonstrated'
}

export function pendingPractice(db, course) {
  if (!selected(course) || !db.prepare("SELECT 1 FROM sqlite_master WHERE name='attempts'").get()) return []
  const tagged = new Set(course.chapters.flatMap(c => c.evidence.map(e => e.activity)))
  const pending = []
  for (const row of db.prepare('SELECT id, evidence FROM attempts ORDER BY rowid DESC').iterate()) {
    if (tagged.has(row.id)) continue
    const entry = JSON.parse(row.evidence)
    const node = selected(course).node
    if (node && (entry.pathId !== node.pathId || entry.nodeId !== node.nodeId)) continue
    if (!node && course.chapters.some(c => c.node?.pathId === entry.pathId && c.node.nodeId === entry.nodeId)) continue
    const outcome = practiceGrade(entry)
    if (outcome !== 'Deferred') pending.push({ activity: row.id, ...entry, grade: outcome })
    if (pending.length === 10) break
  }
  return pending
}

export function tagPractice(db, course, input, date) {
  const chapter = selected(course)
  const entry = pendingPractice(db, course).find(e => e.activity === input.activity)
  if (!entry || chapter?.id !== input.chapter) throw new PlanError('Refresh before tagging this practice.')
  chapter.evidence.push({ date, skill: 'Recall', outcome: entry.grade, task: entry.question,
    answer: entry.answers.join('\n'), activity: entry.activity, verdict: entry.verdict, rung: entry.rung, concept: true })
}
