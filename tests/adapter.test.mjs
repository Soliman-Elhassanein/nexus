import { test } from 'node:test'
import assert from 'node:assert/strict'
import { attempts } from '../src/plugin/adapter.cjs'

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
