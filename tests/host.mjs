// Run from the LearnHarness checkout with its own tsx loader and dependencies.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { POST } from './app/api/chats/route.ts'
import { createFauxCore, fauxAssistantMessage, fauxToolCall } from '@earendil-works/pi-ai'
import { getPluginHost } from './src/server/plugins.ts'
import { handleChatRequest } from './src/server/chat-handler.ts'
import { createTeacherAgent, createPracticeAgent } from './src/agent/teacher-agent.ts'
import { chatStore } from './src/store/chats.ts'
import { runningTurn } from './src/server/turn-runs.ts'

const { LP, LH_DATA_DIR } = process.env
const plugin = LH_DATA_DIR + '/plugins/learning-path'
const { makePath } = await import(LP + '/tests/fixtures.ts')
const path = makePath()
path.modules[0].nodes[0].title = 'Vectors'
fs.mkdirSync(plugin + '/data/paths', { recursive: true })
fs.writeFileSync(plugin + '/data/paths/' + path.id + '.json', JSON.stringify({ schemaVersion: 1, revision: 1, path }))

const host = await getPluginHost()
const call = (name, args) => host.call('learning-path', name, args)
const { createSessionLauncher } = await import(LP + '/src/session-launcher.ts')
const { createBrowserSessionHost } = await import(LP + '/src/native-session-host.ts')
const prompts = new Map()
const browser = createBrowserSessionHost({
  fetch: (url, init) => POST(new Request('http://localhost' + url, init)),
  storage: { setItem: prompts.set.bind(prompts), getItem: prompts.get.bind(prompts), removeItem: prompts.delete.bind(prompts) }
})
let opened
const launcher = createSessionLauncher({ call, app: { openSession(id) { opened = id } } }, { host: browser })

async function session(kind, responses, inputs = []) {
  const options = { pathId: path.id, nodeId: 'n-holistic', kind: kind === 'teach' ? 'teaching' : kind }
  const { chatId, prepared } = await launcher.start(options)
  assert.equal(opened, chatId)
  const staged = JSON.parse(prompts.get('lh.openingPrompt.' + chatId))
  assert.equal(staged.text, prepared.prompt)
  inputs.unshift({ type: 'text', text: staged.text })
  const chat = chatStore.getChat(chatId)
  chatStore.saveSettings(chat.id, { model: { provider: 'openrouter', id: 'z-ai/glm-5.3-flash' } })
  const faux = createFauxCore({})
  faux.setResponses(responses)
  const engine = { model: faux.getModel(), streamFn: faux.streamSimple }
  const factory = ({ messages }) => kind === 'teach'
    ? createTeacherAgent(undefined, { engine, messages })
    : createPracticeAgent({ chatId: chat.id, chatStore }, { engine, messages })
  for (const input of inputs) {
    const request = new Request('http://localhost/api/chat', {
      method: 'POST', body: JSON.stringify({ chatId: chat.id, input })
    })
    const response = await handleChatRequest(request, factory)
    assert.equal(response.status, 200, await response.text())
    const turn = runningTurn(chat.id)
    if (turn) await new Response(turn.subscribe()).text()
  }
  return chat.id
}

const tool = (name, args) => () => fauxAssistantMessage(
  [fauxToolCall(name, args, { id: 'call-' + name })], { stopReason: 'toolUse' })
try {
  await host.setCommunityEnabled(true)
  await host.setEnabled('learning-path', true)
  const initial = await call('nexus.today', {})
  assert.equal(initial.goal, path.title)
  const target = initial.chapters.find(c => c.node.nodeId === 'n-holistic')
  const goal = await call('nexus.today', { action: 'select', date: initial.date, revision: initial.revision, chapter: target.id })
  assert.equal(goal.remaining, 240)
  const finished = await call('nexus.today', { action: 'finish', date: goal.date, revision: goal.revision, id: goal.next })
  const deferred = await call('nexus.today', {
    action: 'defer', date: finished.date, revision: finished.revision, id: finished.next,
    missing: 'Why add separately?', importance: 'Displacement', next: 'Sketch the vectors',
    proof: 'Explain both axes', blocking: false, revisit: finished.date
  })
  assert.equal(deferred.tasks[6].title, 'Sketch the vectors')
  const chapter = deferred
  assert.equal(chapter.gaps[0].chapterId, target.id)
  await call('nexus.today', {
    action: 'assess', date: chapter.date, revision: chapter.revision, chapter: chapter.chapter.id,
    skill: 'Recall', outcome: 'Demonstrated', task: 'State the rule', answer: 'Add matching coordinates.'
  })
  const manual = chatStore.createChat('Manual fallback', 'practice')
  await assert.rejects(call('nexus.sync', { chatId: manual.id }))
  await launcher.attach({ pathId: path.id, nodeId: 'n-holistic', chatId: manual.id, kind: 'practice' })
  assert.deepEqual(await call('nexus.sync', { chatId: manual.id }), [])
  const lesson = await session('teach', [() => fauxAssistantMessage('Add corresponding coordinates.')])
  assert.match(JSON.stringify(chatStore.getChat(lesson).messages), /Add corresponding coordinates/)
  const chatId = await session('practice', [
    tool('problem', { statement: 'Add (1,2) and (3,4).', mode: 'recall', target: ['vectors'], modelSolution: '(4,6)' }),
    tool('conclude', { outcome: 'solved', verdict: 'Both coordinates correct.', rung: null, missClass: null, retest: false }),
    () => fauxAssistantMessage('Correct.')
  ], [{ type: 'thinking', problemCallId: 'call-problem', text: '(4,6)' }])
  await call('paths.updateNode', { pathId: path.id, nodeId: 'n-holistic', progression: 'in_progress' })
  const synced = await call('nexus.today', {})
  assert.equal(synced.chapter.node.progression, 'in_progress')
  assert.equal(synced.chapter.node.sessions.teaching, lesson)
  assert.equal(synced.chapter.node.sessions.practice, chatId)
  assert.equal(synced.practice.length, 1)
  const first = await call('nexus.sync', { chatId })
  assert.equal(first.length, 1)
  assert.equal(first[0].duplicate, true)
  assert.deepEqual(await call('nexus.sync', { chatId }), [{ ...first[0], duplicate: true }])
  const other = await call('nexus.today', { action: 'select', date: synced.date,
    revision: synced.revision, chapter: synced.chapters[1].id })
  assert.deepEqual(other.practice, [])
  await assert.rejects(call('nexus.today', { action: 'tag', activity: first[0].activity,
    chapter: other.chapter.id, revision: other.revision, date: other.date }))
  const inbox = await call('nexus.today', { action: 'select', date: other.date,
    revision: other.revision, chapter: target.id })
  assert.equal(inbox.practice[0].activity, first[0].activity)
  const tagged = await call('nexus.today', { action: 'tag', activity: first[0].activity,
    chapter: inbox.chapter.id, revision: inbox.revision, date: inbox.date })
  assert.equal(tagged.practice.length, 0)
  assert.equal(tagged.reviews.length, 1)
  fs.writeFileSync(LH_DATA_DIR + '/receipt.json', JSON.stringify({ ...first[0], reviews: tagged.reviews }))
} finally {
  await host.dispose()
}
