import { createEmptyCard, fsrs, Rating } from 'ts-fsrs'

// Deterministic, whole-day intervals. Dates represent server-local study days.
const scheduler = fsrs({ enable_fuzz: false, enable_short_term: false })
const noon = date => new Date(date + 'T12:00:00Z')
const iso = date => date.toISOString().slice(0, 10)
const prompts = [
  'What is the main rule for {topic}? Reconstruct it without looking.',
  'What conditions must hold for {topic}? Recall them from memory.',
  'How would you recognize {topic} in a new example? Recall its defining features.',
  'What steps would you use for {topic}? List them from memory.',
  'Which common mistake changes the result in {topic}? State the correct rule.'
]

function fresh(chapter, entries) {
  const used = new Set(chapter.evidence.map(e => e.task.trim().toLowerCase()))
  for (const template of prompts) {
    const question = template.replace('{topic}', () => chapter.title)
    if (!used.has(question.toLowerCase())) return question
  }
  // After the initial prompts, vary the example and the retrieval cue together.
  let n = entries.length
  let question
  do {
    question = 'For ' + chapter.title + ', recall the rule and illustrate it with a new example involving ' + n++ + ' items.'
  } while (used.has(question.toLowerCase()))
  return question
}

export function scheduleFor(chapter) {
  const entries = chapter.evidence.filter(e => e.concept)
  if (!entries.length) return null
  let card = createEmptyCard(noon(entries[0].date))
  for (const entry of entries) {
    // An assisted answer is evidence of help, not independent retrieval.
    const rating = entry.outcome === 'Demonstrated' ? Rating.Good : Rating.Again
    card = scheduler.next(card, noon(entry.date), rating).card
  }
  const due = iso(card.due)
  const question = fresh(chapter, entries)
  const deferred = chapter.snooze?.count === entries.length && chapter.snooze.question === question
    ? chapter.snooze.until : null
  return { chapter: chapter.id, title: chapter.title, due, available: deferred > due ? deferred : due,
    question, stability: card.stability, difficulty: card.difficulty, reviews: card.reps }
}

export function reviewQueue(course) {
  return course.chapters.map(scheduleFor).filter(Boolean)
    .sort((a, b) => a.available.localeCompare(b.available) || a.title.localeCompare(b.title))
}

export function tomorrow(date) {
  return iso(new Date(noon(date).getTime() + 86400000))
}
