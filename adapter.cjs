// Wrap the built Learning Paths backend inside its existing plugin.
function attempts(session, link) {
  if (session?.kind !== 'practice' || link?.kind !== 'practice') throw Error('Link a practice session first')
  const calls = new Map()
  const results = []
  let current
  for (const message of session.messages) {
    if (message.role === 'assistant' && Array.isArray(message.content)) {
      for (const block of message.content) {
        if (block.type === 'toolCall') calls.set(block.id, block)
      }
    }
    if (message.role === 'custom' && message.customType === 'practice-thinking'
        && current && message.details.problemCallId === current.problemId) {
      current.answers.push(message.details.text)
    }
    if (message.role !== 'toolResult' || message.isError !== false) continue
    const call = calls.get(message.toolCallId)
    if (!call || call.name !== message.toolName) continue
    if (call.name === 'problem') {
      current = { pathId: link.pathId, nodeId: link.nodeId, chatId: session.id,
        problemId: call.id, question: call.arguments.statement, answers: [] }
    }
    if (call.name === 'conclude' && current) {
      const { outcome, rung, verdict } = call.arguments
      if (outcome !== 'dismissed' && current.answers.length) {
        results.push({ ...current, outcome, rung, verdict })
      }
      current = undefined
    }
  }
  return results
}

exports.attempts = attempts
exports.activate = function (ctx) {
  let forChat
  const dispose = require('./backend.cjs').activate({
    ...ctx,
    handle(name, callback) {
      if (name === 'sessions.forChat') forChat = callback
      return ctx.handle(name, callback)
    }
  })
  ctx.cleanup(ctx.handle('nexus.sync', async ({ chatId }) => {
    const { link } = await forChat({ chatId })
    const results = []
    const { NEXUS_TOKEN, NEXUS_PORT = '47831' } = process.env
    if (!NEXUS_TOKEN) throw Error('Set NEXUS_TOKEN')
    for (const attempt of attempts(ctx.learning.getSession(chatId), link)) {
      const response = await fetch('http://127.0.0.1:' + Number(NEXUS_PORT) + '/attempts', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
        headers: { Authorization: 'Bearer ' + NEXUS_TOKEN, 'Content-Type': 'application/json' },
        body: JSON.stringify(attempt)
      })
      if (!response.ok) throw Error('Nexus rejected attempt: ' + response.status)
      results.push(await response.json())
    }
    return results
  }))
  return dispose
}
