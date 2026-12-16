const labels = { steady: 'Standard week', lighter: 'Lighter week', prerequisite: 'Review prerequisites', challenge: 'Raise difficulty' }
const ratio = s => s.total ? s.independent + '/' + s.total : 'Untested'

export function weeklyPanel(plan, send, element, button) {
  const { start, stats, energy, suggestion, comparison } = plan.weekly
  const box = element('details', null, 'nx-course nx-week')
  box.append(element('summary', 'Weekly review · ' + labels[suggestion.mode]),
    element('small', start + ' – ' + plan.date), element('strong', 'Energy today'))
  const check = element('div', null, 'nx-controls')
  for (const value of ['tired', 'normal', 'fresh']) {
    const option = button(value[0].toUpperCase() + value.slice(1), () => send('energy', { energy: value }), value === energy)
    option.setAttribute('aria-pressed', String(value === energy))
    check.append(option)
  }
  box.append(check, element('p', stats.active + '/7 study days · ' + stats.tired + ' tired days · ' +
    stats.gaps + ' open gaps · ' + stats.blocking + ' blocking'),
    element('p', 'First assessed this week · ' + (stats.covered.join(', ') || 'None')),
    element('strong', 'Independent successes / attempts'))
  const grid = element('div', null, 'nx-skills')
  for (const [label, result] of [['Delayed recall', stats.delayed], ['Explanation', stats.explanation],
    ['Application', stats.application], ['Transfer', stats.transfer]]) {
    const item = element('div')
    item.append(element('small', label), element('strong', ratio(result)))
    grid.append(item)
  }
  box.append(grid, element('strong', 'Suggested · ' + labels[suggestion.mode]), element('p', suggestion.reason))
  if (comparison) {
    box.append(element('strong', (comparison.active ? 'Active' : 'Ended') + ' · ' + labels[comparison.mode] +
      ' through ' + comparison.until),
      element('p', 'Independent results before · ' + ratio(comparison.before) +
        ' · Following days · ' + ratio(comparison.after)))
  }
  box.append(element('p', 'Choose a load for seven days. You can change it at any time.'))
  const choices = element('div', null, 'nx-controls')
  for (const [mode, label] of Object.entries(labels)) {
    choices.append(button(label, () => send('load', { mode }), mode === suggestion.mode))
  }
  box.append(choices)
  return box
}
