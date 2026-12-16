import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { attempts, server } from '../src/plugin/adapter.cjs'

function tool(name, args, isError = false) {
  return [
    { role: 'assistant', content: [{ type: 'toolCall', name, id: name, arguments: args }] },
    { role: 'toolResult', toolName: name, toolCallId: name, isError }
  ]
}
const pose = tool('problem', { statement: '2+2?', modelSolution: 'secret' })
const answer = (text, problemCallId = 'problem') => ({
  role: 'custom', customType: 'practice-thinking', details: { text, problemCallId }
})
const grade = { outcome: 'solvedWithHints', rung: 'R1', verdict: 'Correct after revision' }
const read = messages => attempts({ id: 's', kind: 'practice', messages },
  { kind: 'practice', pathId: 'p', nodeId: 'n' })

test('only submitted text from this problem is sent, in order', () => {
  assert.deepEqual(read([...pose, answer('3'), answer('other', 'different'), answer('4'), ...tool('conclude', grade)]),
    [{ pathId: 'p', nodeId: 'n', chatId: 's', problemId: 'problem', question: '2+2?', answers: ['3', '4'], ...grade }])
})

test('pending, unanswered, dismissed and failed tool calls do not count', () => {
  assert.deepEqual(read([...pose, answer('3')]), [])
  assert.deepEqual(read([...pose, ...tool('conclude', grade)]), [])
  assert.deepEqual(read([...pose, answer('3'), ...tool('conclude', { outcome: 'dismissed' })]), [])
  assert.deepEqual(read([...pose, answer('3'), ...tool('conclude', grade, true)]), [])
})

test('a native install reads the server address from the plugin data directory', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-'))
  const saved = process.env.NEXUS_TOKEN
  delete process.env.NEXUS_TOKEN
  try {
    assert.throws(() => server(dir), /not configured/)
    fs.writeFileSync(path.join(dir, 'nexus.json'), '{"port":47832,"token":"abc"}')
    assert.deepEqual(server(dir), { port: 47832, token: 'abc' })
    process.env.NEXUS_TOKEN = 'env'
    assert.equal(server(dir).token, 'env')
  } finally {
    if (saved === undefined) delete process.env.NEXUS_TOKEN
    else process.env.NEXUS_TOKEN = saved
    fs.rmSync(dir, { recursive: true })
  }
})
