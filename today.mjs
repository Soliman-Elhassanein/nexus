import { createSessionLauncher } from 'native-launcher'
import { weeklyPanel } from './weekly-view.mjs'
import { chapterPanel, reviewPanel } from './chapter-view.mjs'
import { activate as paths } from 'learning-path'

export function activate(ctx) {
  const cleanup = [
    paths(ctx),
    ctx.registerView({ id: 'today', name: 'Today', mount: (root, signal) => mount(ctx, root, signal) }),
    ctx.registerAction({ id: 'today-open', name: 'Nexus Today', run: () => ctx.app.openView('today') }),
    ctx.placeAction({ id: 'today-sidebar', actionId: 'today-open', location: 'sidebar' })
  ]
  return () => cleanup.reverse().forEach(dispose => dispose())
}

function element(tag, text, className) {
  const node = document.createElement(tag)
  if (text != null) node.textContent = text
  if (className) node.className = className
  return node
}

function button(text, run, primary = false) {
  const node = element('button', text, primary ? 'nx-primary' : '')
  node.type = 'button'
  node.onclick = run
  return node
}

function mount(ctx, root, signal) {
  const page = element('div', null, 'nx-day')
  const body = element('main')
  const error = element('p')
  error.setAttribute('role', 'alert')
  page.append(error, body)
  root.replaceChildren(page)
  let plan, busy = false

  const launcher = createSessionLauncher(ctx)
  async function launch(node, kind, resume = false) {
    if (busy || signal.aborted) return
    busy = true
    error.replaceChildren()
    try {
      if (resume) launcher.open(node.sessions[kind])
      else await launcher.start({ pathId: node.pathId, nodeId: node.nodeId, kind })
    } catch (e) {
      error.textContent = e.message || 'Cannot open the linked session.'
      error.scrollIntoView({ block: 'nearest' })
    } finally {
      busy = false
    }
  }

  async function send(action, values = {}) {
    if (busy || signal.aborted) return
    busy = true
    page.setAttribute('aria-busy', 'true')
    error.replaceChildren()
    try {
      plan = await ctx.call('nexus.today', action ? { ...values, action, date: plan.date, revision: plan.revision } : {})
      if (!signal.aborted) render()
    } catch (e) {
      error.append(e.message || 'Cannot reach Nexus.', button('Refresh Today', () => send()))
      error.scrollIntoView({ block: 'nearest' })
    } finally {
      busy = false
      page.removeAttribute('aria-busy')
    }
  }

  function form(action, fields, label, task) {
    const box = element('form')
    for (const [key, title, type = 'text', value = ''] of fields) {
      const wrapper = element('label', title)
      const options = Array.isArray(type)
      const input = element(options ? 'select' : 'input')
      if (options) {
        input.add(new Option('Choose…', ''))
        for (const option of type) input.add(new Option(option, option))
      }
      if (!options) input.type = type === 'optional' ? 'text' : type
      input.name = key
      input.required = !['checkbox', 'optional'].includes(type)
      if (!options) input.maxLength = 500
      if (type === 'checkbox') input.checked = !!value
      else input.value = value
      if (type === 'date') input.min = value
      wrapper.append(input)
      box.append(wrapper)
    }
    const submit = element('button', label, 'nx-primary')
    box.append(submit)
    if (task && !['placement', 'review'].includes(action)) box.append(button('Cancel', () => box.remove()))
    box.onsubmit = event => {
      event.preventDefault()
      const values = Object.fromEntries(new FormData(box))
      for (const input of box.querySelectorAll('input[type=checkbox]')) values[input.name] = input.checked
      send(action, { ...values, id: task?.id, chapter: task?.chapter, index: task?.index })
    }
    return box
  }

  function row(task) {
    const active = ['ready', 'paused'].includes(task.status)
    const gap = plan.gaps.find(g => g.id === task.gapId)
    const item = element('article')
    const info = element('div')
    const next = plan.next === task.id
    if (next) item.className = 'nx-next'
    const status = !active || task.status === 'paused' ? task.status : next ? 'Up next' : ''
    info.append(element('small', [status, task.minutes + ' min', gap && 'Revisit', task.carried && 'Carried forward'].filter(Boolean).join(' · ')),
      element('strong', task.title), element('p', task.purpose))
    const owner = plan.chapters.find(c => c.id === (gap?.chapterId ?? task.chapterId))
    if (owner && owner.id !== plan.chapter?.id) {
      info.append(button('Return to ' + owner.title, () => send('select', { chapter: owner.id })))
    }
    if (gap) info.append(element('p', 'Resolution goal · ' + gap.proof))
    item.append(info)
    if (!active) return item
    const controls = element('div', null, 'nx-controls')
    const tomorrow = new Date(Date.parse(plan.date) + 86400000).toISOString().slice(0, 10)
    const revisit = gap || task.block !== 'Morning' ? tomorrow : plan.date
    const act = action => send(action, { id: task.id })
    function edit(box) {
      item.querySelector('form')?.remove()
      item.append(box)
      box.querySelector('input').focus()
    }
    if (active && task.reviewId) {
      controls.append(button('Answer review', () => {
        const target = body.querySelector('[data-review="' + task.reviewId + '"]')
        if (!target) return render()
        target.closest('details').open = true
        target.scrollIntoView({ block: 'center' })
        target.querySelector('input')?.focus()
      }))
    }
    if (owner?.node && !task.reviewId && (task.kind || gap)) {
      const kind = task.kind ?? 'teaching'
      const resume = !!owner.node.sessions[kind]
      controls.append(button((resume ? 'Resume ' : 'Start ') + kind, () => launch(owner.node, kind, resume)))
    }
    if (task.status === 'paused') controls.append(button('Resume', () => act('resume')))
    else controls.append(button('Pause', () => act('pause')))
    if (!task.rest) controls.append(button('Defer', () => edit(form('defer', [
      ['missing', 'What is unclear?', 'text', gap?.missing],
      ['importance', 'Why does it matter?', 'text', gap?.importance],
      ['blocking', 'Blocks the next step', 'checkbox', gap?.blocking],
      ['next', 'Next action', 'text', gap?.action],
      ['revisit', 'Revisit on', 'date', revisit],
      ['proof', 'What would resolve it?', 'text', gap?.proof]
    ], 'Save gap', task))))
    if (!task.reviewId) controls.append(button(gap ? 'Resolve' : 'Finish', () => gap
      ? edit(form('finish', [['evidence', 'How did you verify it?']], 'Save evidence', task))
      : act('finish'), next))
    item.append(controls)
    return item
  }

  function render() {
    body.replaceChildren(element('small', 'NEXUS   /   ' + plan.date))
    if (!plan.goal) {
      body.append(element('h1', 'Choose a learning path'),
        element('p', 'Create a path in Learning Paths, then come back here to plan your day.'),
        button('Open Learning Paths', () => ctx.app.openView('paths'), true),
        button('Refresh', () => send()))
      return
    }
    body.append(element('h1', plan.goal))
    const bar = element('div', null, 'nx-controls')
    for (const [mode, title] of [['full', 'Full day'], ['minimum', 'Minimum'], ['recovery', 'Recovery']]) {
      const option = button(title, () => send('mode', { mode }), plan.mode === mode)
      option.setAttribute('aria-pressed', String(plan.mode === mode))
      bar.append(option)
    }
    bar.append(button('Learning Paths', () => ctx.app.openView('paths')), button('Refresh', () => send()))
    body.append(bar, element('p', plan.mode === 'recovery' ? 'Rest today. Open gaps will stay on your list.'
      : plan.remaining ? plan.remaining + ' minutes remaining' : 'No scheduled tasks left today.'))
    if (plan.tasks.length) {
      const meter = element('progress')
      meter.max = plan.tasks.length
      meter.value = plan.tasks.filter(t => t.status === 'done').length
      meter.setAttribute('aria-label', 'Completed tasks')
      body.append(meter, element('small', meter.value + ' of ' + meter.max + ' finished'))
    }
    const open = body.dataset.weekly === 'true'
    const weekly = weeklyPanel(plan, send, element, button)
    weekly.open = open
    weekly.ontoggle = () => { body.dataset.weekly = String(weekly.open) }
    body.append(weekly)
    if (plan.reviews.length) body.append(reviewPanel(plan, send, element, button, form))
    if (plan.skipped) body.append(element('p', 'Could not sync ' + plan.skipped + ' linked sessions. Refresh to retry.'))
    body.append(chapterPanel(plan, send, element, button, form, launch))
    let block
    for (const task of plan.tasks) {
      if (block !== task.block) {
        block = task.block
        body.append(element('h3', block))
      }
      body.append(row(task))
    }
    if (plan.gaps.length) body.append(element('h3', 'Understanding gaps'))
    for (const gap of plan.gaps) {
      const card = element('section')
      card.append(element('small', gap.evidence ? 'Resolved' : gap.revisit + (gap.blocking ? ' · Blocking' : ' · Nonblocking')),
        element('strong', gap.missing), element('p', gap.importance),
        element('p', 'Next · ' + gap.action), element('p', 'Resolution goal · ' + gap.proof))
      if (gap.evidence) card.append(element('p', 'Evidence · ' + gap.evidence))
      body.append(card)
    }
  }
  body.append(element('p', 'Loading today’s plan…'))
  send()
  return () => page.remove()
}
