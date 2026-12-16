import { passes, skills, outcomes } from '../shared/stages.mjs'

export function chapterPanel(plan, send, element, button, form, launch) {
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
  function label(item) {
    return (item.node ? item.node.path + ' / ' + item.node.module : item.archived ? 'Archived' : 'Legacy') + ' / ' + item.title
  }
  if (chapter) {
    const choose = element('select')
    choose.setAttribute('aria-label', 'Current node')
    for (const item of plan.chapters) {
      choose.add(new Option(label(item) + ' · ' + item.pass, item.id, false, item.id === chapter.id))
    }
    choose.onchange = () => send('select', { chapter: choose.value })
    controls.append(choose)
  }
  if (chapter?.node && !chapter.archived) {
    const node = chapter.node
    panel.append(element('small', 'Learning Paths · ' + node.progression.replace('_', ' ')), element('p', node.goal))
    if (node.artifact) panel.append(element('p', 'Artifact · ' + node.artifact))
    for (const error of node.errors) panel.append(element('p', 'Watch for · ' + error))
    const sessions = element('div', null, 'nx-controls')
    for (const kind of ['teaching', 'practice']) {
      if (node.sessions[kind]) sessions.append(button('Open ' + kind, () => launch(node, kind, true)))
      sessions.append(button('New ' + kind, () => launch(node, kind)))
    }
    panel.append(sessions)
  } else if (chapter?.archived) {
    panel.append(element('p', 'This node is no longer available. Its evidence and reviews are preserved.'))
  } else if (chapter) {
    const targets = plan.chapters.filter(c => c.unused)
    const choose = element('select')
    choose.setAttribute('aria-label', 'Link existing history to node')
    choose.add(new Option('Choose an unused node…', ''))
    for (const item of targets) choose.add(new Option(label(item), item.id))
    if (targets.length) controls.append(choose, button('Link history', () => {
      if (choose.value && window.confirm('Move this history to ' + choose.selectedOptions[0].text + '?')) {
        action('link', { target: choose.value })
      }
    }))
  }
  panel.append(editor)
  if (!chapter) {
    panel.append(element('p', 'Create a path in Learning Paths to start training.'))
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
  if (chapter.prompt) {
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
  }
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
    item.dataset.review = chapter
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
