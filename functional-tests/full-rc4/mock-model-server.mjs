import {randomUUID, timingSafeEqual} from 'node:crypto'
import {createServer} from 'node:http'

const key = process.env.MOCK_MODEL_KEY
const port = Number(process.env.MOCK_MODEL_PORT ?? '8731')
if (!key || key.length < 16) throw new Error('Set MOCK_MODEL_KEY to a dedicated test key of at least 16 characters')
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('MOCK_MODEL_PORT must be a valid TCP port')

const models = ['mock-light', 'mock-heavy']
const expectedAuth = Buffer.from(`Bearer ${key}`)
const inputLimit = 2 * 1024 * 1024

function json(response, status, body) {
  response.writeHead(status, {'content-type': 'application/json; charset=utf-8'})
  response.end(JSON.stringify(body))
}

function fixtureResponse(input) {
  const prompt = typeof input === 'string' ? input : JSON.stringify(input ?? '')
  const reviewFile = /Changes made to `([^`]+)` for your review/.exec(prompt)?.[1]
  if (reviewFile === 'rc4-b4/receipt.mjs') {
    const hunks = [...prompt.matchAll(/---new_hunk---([\s\S]*?)---old_hunk---/g)]
    const line = hunks.map(([, hunk]) => /^[ \t]*(\d+):[^\n]*for\s*\([^\n]*\bindex\s*(?:<\s*items\.length\s*-\s*1|<=\s*items\.length\s*-\s*2)\b/m.exec(hunk)).find(Boolean)?.[1]
    if (line) {
      return {kind: 'b4-finding', text: `${line}-${line}:\n[severity: major]\n[RC4-B4] The loop skips the last line item and undercounts this receipt.\n---`}
    }
  }
  if (reviewFile) return {kind: 'review', text: 'LGTM!'}
  const summary = 'Synthetic receipt fixture changes for the release regression.'
  return {kind: 'summary', text: prompt.includes('[TRIAGE]') ? `${summary}\n[TRIAGE]: NEEDS_REVIEW` : summary}
}

const server = createServer(async (request, response) => {
  const path = request.url?.split('?')[0]
  if (request.method === 'GET' && path === '/health') return json(response, 200, {ok: true})
  const auth = Buffer.from(request.headers.authorization ?? '')
  if (auth.length !== expectedAuth.length || !timingSafeEqual(auth, expectedAuth)) {
    return json(response, 401, {error: {message: 'Invalid mock bearer token'}})
  }

  if (request.method === 'GET' && path === '/v1/models') {
    return json(response, 200, {object: 'list', data: models.map(id => ({id, object: 'model', created: 0, owned_by: 'test-fixture'}))})
  }
  if (request.method !== 'POST' || path !== '/v1/responses') {
    return json(response, 404, {error: {message: 'Only the fixture Responses API is available'}})
  }

  const chunks = []
  let size = 0
  let payload
  try {
    for await (const chunk of request) {
      size += chunk.length
      if (size > inputLimit) return json(response, 413, {error: {message: 'Fixture input is too large'}})
      chunks.push(chunk)
    }
    payload = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    return json(response, 400, {error: {message: 'Invalid JSON request'}})
  }
  if (!models.includes(payload?.model)) {
    return json(response, 400, {error: {message: 'Use mock-light or mock-heavy'}})
  }
  if (payload.stream === true) {
    return json(response, 400, {error: {message: 'The fixture expects a non-streaming Responses request'}})
  }

  const {kind, text} = fixtureResponse(payload.input)
  console.log(`model=${payload.model} fixture=${kind}`)
  return json(response, 200, {
    id: `resp_${randomUUID()}`,
    object: 'response',
    created_at: Math.floor(Date.now() / 1000),
    model: payload.model,
    status: 'completed',
    output: [{
      id: `msg_${randomUUID()}`,
      type: 'message',
      role: 'assistant',
      status: 'completed',
      content: [{type: 'output_text', text, annotations: []}]
    }],
    usage: {input_tokens: 70, output_tokens: 12, total_tokens: 82}
  })
})

server.listen(port, '127.0.0.1', () => console.log(`Mock model service ready at http://127.0.0.1:${port}/v1`))
