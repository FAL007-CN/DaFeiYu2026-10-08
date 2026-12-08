/**
 * 极简 OpenAI 兼容 mock 接口，用于自动化检查。
 * - 支持 /v1/chat/completions（流式与非流式）
 * - 自带 CORS，浏览器端可直连
 * - 会把每次请求存下来，并判断「最后两条用户消息是否重复」
 *   GET /__state 返回 { requests: [...] }，供 Playwright 断言
 */
import http from 'node:http'

const PORT = Number(process.env.PORT || 8799)
const requests = []

function textOf(content) {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content.map((p) => (p && p.type === 'text' ? String(p.text || '') : '')).join('')
  }
  return ''
}

function detectDup(messages) {
  const users = messages.filter((m) => m.role === 'user')
  if (users.length < 2) return false
  const a = textOf(users[users.length - 1].content).trim()
  const b = textOf(users[users.length - 2].content).trim()
  return !!a && a === b
}

function json(res, code, data) {
  const body = JSON.stringify(data)
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Content-Length': Buffer.byteLength(body),
  })
  res.end(body)
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Max-Age': '600',
    })
    res.end()
    return
  }

  if (req.method === 'GET' && req.url.startsWith('/__state')) {
    json(res, 200, { requests })
    return
  }

  if (req.method === 'GET' && req.url.startsWith('/__reset')) {
    requests.length = 0
    json(res, 200, { ok: true })
    return
  }

  if (req.method === 'GET' && req.url.startsWith('/v1/models')) {
    json(res, 200, { data: [{ id: 'mock-chat' }, { id: 'mock-vision' }] })
    return
  }

  if (req.method === 'POST' && req.url.startsWith('/v1/chat/completions')) {
    let raw = ''
    for await (const chunk of req) raw += chunk
    let body = {}
    try {
      body = JSON.parse(raw || '{}')
    } catch {
      json(res, 400, { error: { message: 'bad json' } })
      return
    }

    const messages = Array.isArray(body.messages) ? body.messages : []
    const dup = detectDup(messages)
    const last = textOf((messages[messages.length - 1] || {}).content).trim()
    const reply = dup
      ? '【MOCK-DUP】你上面好像发了两条一模一样的话。'
      : '【MOCK-OK】收到：' + (last.slice(0, 24) || '（空）')

    requests.push({
      at: Date.now(),
      dup,
      count: messages.length,
      tail: messages.slice(-3).map((m) => ({ role: m.role, text: textOf(m.content).slice(0, 40) })),
      lastUser: last.slice(0, 40),
    })

    if (body.stream) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': '*',
      })
      const pieces = reply.match(/[\s\S]{1,6}/g) || [reply]
      for (const piece of pieces) {
        res.write(
          'data: ' +
            JSON.stringify({ choices: [{ delta: { content: piece } }] }) +
            '\n\n',
        )
        await new Promise((r) => setTimeout(r, 12))
      }
      res.write('data: [DONE]\n\n')
      res.end()
      return
    }

    json(res, 200, {
      id: 'mock-' + Date.now(),
      model: body.model || 'mock-chat',
      choices: [{ message: { role: 'assistant', content: reply }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
    })
    return
  }

  json(res, 404, { error: { message: 'not found' } })
})

server.listen(PORT, '0.0.0.0', () => {
  console.log('mock-llm listening on http://127.0.0.1:' + PORT + '  (/v1/chat/completions)')
})
