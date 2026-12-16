import { passes, skills, outcomes } from './stages.mjs'

export function chapterPanel(plan, send, element, button, form) {
  const panel = element('section', null, 'nx-course')
  const chapter = plan.chapter
  const controls = element('div', null, 'nx-controls')
  panel.append(controls)
  const action = (name, values) => send(name, { chapter: chapter.id, ...values })
  const editor = element('div')
  function edit(box) {
    editor.replaceChildren(box)
    box.querySelector('input,select')?.focus()
  }
  if (chapter) {
    const choose = element('select')
    choose.setAttribute('aria-label', 'Current chapter')
    for (const item of plan.chapters) {
      choose.add(new Option(item.title + ' · ' + item.pass, item.id, false, item.id === chapter.id))
    }
    choose.onchange = () => send('select', { chapter: choose.value })
    controls.append(choose)
  }
  function addChapter(example = {}) {
    const box = form('chapter', [
      ['title', 'Chapter title'], ['prerequisite', 'Prerequisite to check'],
      ['prompt', 'Short placement task to try without notes'],
      ['resource', 'Intermediate resource or lesson (optional)', 'optional']
    ], 'Save chapter', {})
    for (const [key, value] of Object.entries(example)) box.elements[key].value = value
    edit(box)
  }
  controls.append(button('Add chapter', () => addChapter()))
  if (!chapter) controls.append(button('Try a chain rule example', () => addChapter({
    title: 'Chain rule', prerequisite: 'Function composition',
    prompt: 'If f(t) = t² and g(x) = 3x + 1, write f(g(x)). Which operation happens first?',
    resource: 'Composition means feeding one output into the next function. For f(t) = t² and g(x) = x + 2, first form x + 2, then square it to get (x + 2)². Now retry with 3x + 1.'
  })))
  panel.append(editor)
  if (!chapter) {
    panel.append(element('p', 'Add a chapter to check prerequisites and track what you can do.'))
    return panel
  }
  const fields = { chapter: chapter.id }
  const check = chapter.checks.at(-1)
  const passBar = element('div', null, 'nx-controls')
  for (const pass of Object.keys(passes)) {
    const option = button(pass, () => action('pass', { pass }), pass === chapter.pass)
    option.setAttribute('aria-pressed', String(chapter.pass === pass))
    passBar.append(option)
  }
  panel.append(element('h3', 'Learning pass'), passBar, element('p', passes[chapter.pass]))
  const placement = element('details')
  placement.open = !check || ['suggested', 'accepted'].includes(check.status)
  placement.append(element('summary', 'Placement · ' + chapter.prerequisite + (check ? ' · ' + check.status : '')))
  placement.append(element('strong', chapter.prompt))
  if (check) placement.append(element('p', check.result + ' · ' + check.answer))
  if (check?.status === 'suggested' || check?.status === 'accepted') {
    placement.append(element('p', 'Review ' + chapter.prerequisite + ' before returning to ' + chapter.title + '.'),
      element('strong', chapter.resource))
    if (check.status === 'suggested') {
      placement.append(button('Accept review', () => action('decide', { decision: 'accepted' }), true),
        button('Dismiss', () => action('decide', { decision: 'dismissed' })))
    } else {
      placement.append(form('review', [['evidence', 'Retry the placement task. What can you do now?']],
        'Complete review', fields))
    }
  } else {
    if (check?.evidence) placement.append(element('p', 'Review evidence · ' + check.evidence))
    placement.append(form('placement', [['answer', 'Your answer or where you got stuck'],
      ['result', 'How did you solve it?', ['Independent', 'Needed help', 'Could not solve']]],
    'Check placement', fields))
  }
  panel.append(placement)
  const head = element('div', null, 'nx-controls')
  head.append(button('Record evidence', () => edit(form('assess', [
    ['skill', 'Skill', skills], ['task', 'Question or task'], ['answer', 'Your answer and any help used'],
    ['outcome', 'Self-assessment', outcomes],
    ['concept', 'Schedule concept recall with FSRS (Recall only, exclude flashcards)', 'checkbox']
  ], 'Save assessment', fields)), true))
  panel.append(head)
  const grid = element('div', null, 'nx-skills')
  for (const { skill, outcome, index } of chapter.judgments) {
    const card = element('div')
    card.append(element('small', skill), element('strong', outcome))
    if (index >= 0) {
      const link = button('Evidence #' + (index + 1), () => {
        history.open = true
        history.children[index + 1].scrollIntoView({ block: 'center' })
      })
      card.append(link)
    }
    grid.append(card)
  }
  const history = element('details')
  history.append(element('summary', 'Assessment history · ' + chapter.evidence.length))
  chapter.evidence.forEach((entry, index) => {
    const item = element('section')
    item.append(element('small', '#' + (index + 1) + ' · ' + entry.date + ' · ' + entry.skill + ' · ' + entry.outcome),
      element('strong', entry.task), element('p', entry.answer))
    if (entry.activity) item.append(element('p', 'Host verdict · ' + entry.verdict + ' · Hint level ' + (entry.rung ?? 'none')))
    for (const change of entry.corrections ?? []) {
      item.append(element('p', change.date + ' · Previously ' + change.previous + ' · ' + change.reason))
    }
    item.append(button('Correct grade', () => edit(form('correct', [
      ['outcome', 'Correct grade', outcomes.filter(value => value !== entry.outcome)],
      ['reason', 'Why did the grade change?']
    ], 'Apply correction', { ...fields, index }))))
    history.append(item)
  })
  panel.append(grid, history)
  if (plan.practice.length) {
    const inbox = element('details')
    inbox.append(element('summary', 'Recent synced practice · ' + plan.practice.length))
    inbox.append(element('p', 'Only tag concept recall for this chapter. Leave flashcards and unrelated problems untagged.'))
    for (const entry of plan.practice) {
      const item = element('section')
      item.append(element('strong', entry.question), element('p', entry.answers.join(' / ')),
        element('p', entry.grade + ' · ' + entry.verdict),
        button('Schedule recall for ' + chapter.title, () => action('tag', { activity: entry.activity })))
      inbox.append(item)
    }
    panel.append(inbox)
  }
  return panel
}

export function reviewPanel(plan, send, element, button, form) {
  const box = element('details', null, 'nx-course')
  const due = plan.reviews.filter(r => r.available <= plan.date)
  box.open = due.length > 0 && plan.mode !== 'recovery'
  box.append(element('summary', 'Concept reviews · ' + due.length + ' due'))
  for (const review of plan.reviews) {
    const item = element('section')
    const chapter = review.chapter
    item.append(element('strong', review.title), element('small', 'Next · ' + review.available +
      ' · Stability ' + review.stability.toFixed(1) + ' days'))
    if (review.available <= plan.date) {
      item.append(element('p', review.question),
        form('retrieve', [['answer', 'Your answer and any hints'], ['outcome', 'Result', outcomes]],
          'Record review', { chapter }),
        button('Later today', () => item.remove()),
        button('Defer to tomorrow', () => send('snooze', { chapter })))
    }
    box.append(item)
  }
  return box
}
