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

// The dev launcher passes the server address in the environment. A native
// install writes it to nexus.json in the plugin's data directory instead.
let dataDirectory
function server(dir = dataDirectory) {
  const { NEXUS_TOKEN, NEXUS_PORT = '47831' } = process.env
  if (NEXUS_TOKEN) return { token: NEXUS_TOKEN, port: NEXUS_PORT }
  try {
    return JSON.parse(require('node:fs').readFileSync(require('node:path').join(dir, 'nexus.json'), 'utf8'))
  } catch {
    throw Error('Nexus is not configured. Run ./nexus --install')
  }
}

async function request(route, body) {
  const { token, port } = server()
  const response = await fetch('http://127.0.0.1:' + Number(port) + route, {
    method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(5000),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  })
  const data = await response.json()
  if (!response.ok) throw Error(data.error || 'Nexus request failed')
  return data
}

exports.attempts = attempts
exports.server = server
exports.activate = function (ctx) {
  dataDirectory = ctx.dataDirectory
  const handlers = new Map()
  const dispose = require('./backend.cjs').activate({
    ...ctx,
    handle(name, callback) {
      handlers.set(name, callback)
      return ctx.handle(name, callback)
    }
  })
  ctx.cleanup(ctx.handle('nexus.sync', async ({ chatId }) => {
    const { link } = await handlers.get('sessions.forChat')({ chatId })
    const results = []
    for (const attempt of attempts(ctx.learning.getSession(chatId), link)) {
      results.push(await request('/attempts', attempt))
    }
    return results
  }))
  const synced = new Map()
  // Pull a fresh snapshot when Today opens. The native store owns the curriculum.
  ctx.cleanup(ctx.handle('nexus.today', async input => {
    if (input?.action) return request('/today', input)
    const { paths } = await handlers.get('paths.list')()
    const nodes = []
    let skipped = 0
    for (const { id } of paths) {
      const { path } = await handlers.get('paths.get')({ id })
      for (const module of path.modules) {
        for (const node of module.nodes) {
          const sessions = {}
          for (const { chatId, kind } of node.childSessions) {
            try {
              const session = ctx.learning.getSession(chatId)
              if (!session) continue
              sessions[kind] = chatId
              if (kind !== 'practice') continue
              const link = { pathId: id, nodeId: node.id, kind }
              for (const attempt of attempts(session, link)) {
                const key = JSON.stringify([chatId, attempt.problemId])
                const fingerprint = require('node:crypto').createHash('sha256').update(JSON.stringify(attempt)).digest('hex')
                if (synced.get(key) === fingerprint) continue
                await request('/attempts', attempt)
                synced.set(key, fingerprint)
              }
            } catch {
              skipped++
            }
          }
          nodes.push({ pathId: id, nodeId: node.id, path: path.title, module: module.title,
            title: node.title, goal: node.goal, progression: node.progression, sessions,
            artifact: node.artifactNote, errors: node.errors.filter(e => !e.resolved).map(e => e.summary) })
        }
      }
    }
    const plan = await request('/today', { action: 'syncPaths', nodes })
    return { ...plan, skipped }
  }))
  return dispose
}
