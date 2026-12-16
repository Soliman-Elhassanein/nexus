import { scheduleFor, tomorrow } from './retention.mjs'
import { randomUUID } from 'node:crypto'

import { passes, skills, outcomes } from '../shared/stages.mjs'

export class PlanError extends Error {}

export function required(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 500) {
    throw new PlanError('Use 1–500 characters per field.')
  }
  return value.trim()
}

function choice(value, options) {
  if (!options.includes(value)) throw new PlanError('Invalid selection.')
  return value
}

export function loadCurriculum(db) {
  db.exec('CREATE TABLE IF NOT EXISTS curriculum (id INTEGER PRIMARY KEY, data TEXT NOT NULL)')
  const row = db.prepare('SELECT data FROM curriculum WHERE id = 1').get()
  return row ? JSON.parse(row.data) : { chapters: [], active: null }
}

export function saveCurriculum(db, curriculum) {
  db.prepare('INSERT OR REPLACE INTO curriculum VALUES (1, ?)').run(JSON.stringify(curriculum))
}

export function selected(course) {
  return course.chapters.find(c => c.id === course.active)
}

export function changeChapter(course, input, date) {
  if (input.action === 'chapter') {
    const title = required(input.title)
    if (course.chapters.some(c => c.title.toLowerCase() === title.toLowerCase())) {
      throw new PlanError('Choose a distinct chapter title.')
    }
    const chapter = {
      id: randomUUID(), title, pass: 'Survey', prerequisite: required(input.prerequisite),
      prompt: required(input.prompt),
      resource: input.resource ? required(input.resource) :
        'Use a worked example of ' + input.prerequisite.trim() + '. Cover the solution, repeat each step and retry the placement task.',
      checks: [], evidence: []
    }
    course.chapters.push(chapter)
    course.active = chapter.id
    return
  }
  if (input.action === 'select') {
    course.active = choice(input.chapter, course.chapters.map(c => c.id))
    return
  }
  const chapter = ['retrieve', 'snooze'].includes(input.action)
    ? course.chapters.find(c => c.id === input.chapter) : selected(course)
  if (!chapter || chapter.id !== input.chapter) throw new PlanError('Select a chapter first.')
  const check = chapter.checks.at(-1)
  switch (input.action) {
    case 'pass':
      chapter.pass = choice(input.pass, Object.keys(passes))
      break
    case 'placement': {
      if (check?.status === 'accepted' || check?.status === 'suggested') throw new PlanError('Decide on the review first.')
      const result = choice(input.result, ['Independent', 'Needed help', 'Could not solve'])
      chapter.checks.push({ date, result, answer: required(input.answer),
        status: result === 'Independent' ? 'ready' : 'suggested' })
      break
    }
    case 'decide':
      if (check?.status !== 'suggested') throw new PlanError('No pending suggestion.')
      check.status = choice(input.decision, ['accepted', 'dismissed'])
      break
    case 'review':
      if (check?.status !== 'accepted') throw new PlanError('Accept a review first.')
      check.evidence = required(input.evidence)
      check.completed = date
      check.status = 'reviewed'
      break
    case 'correct': {
      const entry = Number.isInteger(input.index) && chapter.evidence[input.index]
      if (!entry) throw new PlanError('Select an existing assessment.')
      const outcome = choice(input.outcome, outcomes)
      if (entry.outcome === outcome) throw new PlanError('Choose a different grade.')
      entry.corrections ??= []
      entry.corrections.push({ date, previous: entry.outcome, reason: required(input.reason) })
      entry.outcome = outcome
      break
    }
    case 'retrieve':
    case 'snooze': {
      const review = scheduleFor(chapter)
      if (!review || review.available > date) throw new PlanError('No review due.')
      if (input.action === 'snooze') {
        chapter.snooze = { until: tomorrow(date), question: review.question, count: review.reviews }
      } else {
        chapter.evidence.push({ date, skill: 'Recall', concept: true, delayed: true, task: review.question,
          answer: required(input.answer), outcome: choice(input.outcome, outcomes) })
      }
      break
    }
    case 'assess':
      if (input.concept && (input.concept !== true || input.skill !== 'Recall')) {
        throw new PlanError('Only tag unaided concept retrieval tasks under Recall.')
      }
      chapter.evidence.push({ date, skill: choice(input.skill, skills), outcome: choice(input.outcome, outcomes),
        task: required(input.task), answer: required(input.answer), concept: input.concept === true })
      break
    default:
      throw new PlanError('Unknown chapter action.')
  }
}

// Each displayed judgment points to a specific saved attempt, never to a pass or a deferral.
export function chapterView(course) {
  const chapter = selected(course)
  const chapters = course.chapters.map(({ id, title, pass, node, archived, evidence, legacyTitle }) => ({
    id, title, pass, archived, node: node && !archived ? node : undefined,
    unused: !!node && !archived && !legacyTitle && !evidence.length && pass === 'Survey'
  }))
  if (!chapter) return { chapters }
  const judgments = skills.map(skill => {
    const index = chapter.evidence.findLastIndex(e => e.skill === skill)
    return { skill, index, outcome: chapter.evidence[index]?.outcome ?? 'Untested' }
  })
  return { chapters, chapter: { ...chapter, judgments } }
}
