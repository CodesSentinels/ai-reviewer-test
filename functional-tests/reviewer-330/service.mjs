import {createHash} from 'node:crypto'
import { createServer } from 'node:http'
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import {
  append, attempt, dir, fixtureDir, holdCases, isCommand, modelProbe, pr, scenario,
  sourceProbe, token, usagePath
} from './shared.mjs'

const storage = join(dir, 'objects')
mkdirSync(storage, { mode: 0o700 })
const states = new Map()
const qualityAttempts = new Map()
const platformVariant = 'writes'
const threadPaths = new Map()
let failedFileRead = false
const withinHold = () => holdCases.has(scenario) && attempt === 1 &&
  (scenario !== 'stale' || isCommand)
let serial = 0
let held = false
const eventTitle = () => JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')).pull_request.title

async function github(path, body) {
  const response = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/${path}`, {
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${process.env.STATUS_TOKEN}`
    },
    ...(body && { method: 'POST', body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(10000)
  })
  if (!response.ok) throw new Error(`GitHub fixture control failed with ${response.status}`)
  return response.json()
}

async function hold(file) {
  if (held || !withinHold() || !['h1', 'review'].includes(file)) return
  if (scenario === 'burst' && eventTitle() !== 'GH330 H1') return
  held = true
  await github(`statuses/${pr.head.sha}`, {
    state: 'pending',
    context: `reviewer-330/${scenario}`,
    description: 'Synthetic model response is held',
    target_url: `https://github.com/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
  })
  append('model.jsonl', { kind: 'held', file })
  for (let n = 0; n < 75; n++) {
    const current = await github(`pulls/${pr.number}`)
    if (current.body?.includes('<!-- gh330:release -->')) {
      append('model.jsonl', { kind: 'released', file })
      return
    }
    await delay(3000)
  }
  append('model.jsonl', { kind: 'hold-expired', file })
  throw new Error('The model hold expired before the probe was released')
}

function toolFor(file, step) {
  if (scenario === 'readonly' && file === 'readonly' && step < 10) {
    const commands = [
      ['list_directory', { path: fixtureDir }],
      ['search_code', { query: 'formatPrice' }],
      ...Array.from({ length: 8 }, (_, index) =>
        ['read_file', { path: `${fixtureDir}/readonly.js`, start_line: index + 1, end_line: index + 1 }])
    ]
    const [name, args] = commands[step]
    return { type: 'function_call', name, arguments: JSON.stringify(args) }
  }
  if (scenario === 'command' && file === 'review' && step === 0) {
    return { type: 'function_call', name: 'read_file', arguments: JSON.stringify({ path: `${fixtureDir}/review.js` }) }
  }
  if (scenario === 'tools' && file === 'shell' && step <= 8) {
    return { type: 'shell_call', action: { commands: [
      step === 0
        ? 'if [ "${AI_REVIEWER_USAGE_ENDPOINT+x}" = x ]; then printf gh330-usage-present; else printf gh330-usage-absent; fi'
        : 'printf gh330-shell-probe'
    ] } }
  }
}

async function model(data, chat) {
  const message = chat
    ? data.messages.filter(m => m.role === 'user').map(m => m.content).join('\n')
    : typeof data.input === 'string' ? data.input : JSON.stringify(data.input)
  const previous = states.get(data.previous_response_id)
  const reviewPath = /Changes made to `probe330\/([a-z0-9-]+)\.js` for your review/.exec(message)
  const file = previous?.file ?? reviewPath?.[1] ?? null
  const step = previous ? previous.step + 1 : 0
  const id = `resp_gh330_${++serial}`
  const tools = (data.tools ?? []).length
  const tool = toolFor(file, step)
  const isError = ['metadata', 'full'].includes(scenario) &&
    file === 'failure'
  append('model.jsonl', {
    kind: 'request', id, chat, model: data.model, file, step, tools,
    type: tool?.name ?? tool?.type ?? null, injectedError: isError,
    shellClean: message.includes('gh330-usage-absent'),
    headSourceRead: step > 0 && message.includes(sourceProbe)
  })
  await hold(file)
  if (isError) return [429, { error: { type: 'rate_limit_error', message: `${modelProbe} ${token}` } }]

  const attempts = file == null ? 0 : (qualityAttempts.get(file) ?? 0) + 1
  if (file != null) qualityAttempts.set(file, attempts)
  const failureStatus = file === 'rate-limit' ? 429 : file === 'upstream' ? 503 : null
  const quality = outcome => append('model.jsonl', {kind: 'quality', file, outcome})
  if (failureStatus && attempts === 1) {
    quality(String(failureStatus))
    return [failureStatus, {error: {message: 'Synthetic transient model response'}}]
  }
  if (file === 'deadline' && attempts === 1) {
    quality('timeout')
    await delay(4500)
    return [503, {error: {message: 'Fixture reply arrived after the client timeout'}}]
  }
  if (file === 'json') {
    quality('malformed-json')
    return [200, undefined]
  }
  const triage = message.includes('[TRIAGE]')
    ? (message.includes('styleOrder') ? '\n[TRIAGE]: APPROVED' : '\n[TRIAGE]: NEEDS_REVIEW') : ''
  let qualityText
  if (file === 'nits' || file === 'greeter') {
    quality('lgtm')
    qualityText = '2-2:\nLGTM!\n---'
  } else if (file === 'empty') {
    quality('empty')
    qualityText = ''
  } else if (file === 'model-format') {
    quality('malformed-text')
    qualityText = 'Unknown line range. This fixture has no valid review record.'
  } else if (file === 'accepted' || file === 'declined') {
    qualityText = file === 'accepted'
      ? '2-2:\n[severity: major]\n[PLATFORM-FINDING-accepted] Check the tax rate used for this price.\n---'
      : '2-2:\n[severity: major]\n[PLATFORM-FINDING-declined] Verify this rounding mode for display.\n---'
  } else if (file === 'positive' || failureStatus || file === 'deadline') {
    quality('recovered')
    qualityText = '2-2:\n[severity: major]\n[RECOVERED] Verify the fee adjustment for this calculation.\n---'
  } else if (file == null) {
    qualityText = 'Synthetic greeting and pricing review summary.' + triage
  }
  const critical = 'Synthetic high-priority finding. The fixed rate is applied twice and inflates the invoice total.'
  const noise = [
    '2-2:\n[severity: minor]\n[NOISE-MINOR] Simplify the local constant name for readability.',
    `4-4:\n[severity: critical]\n[NOISE-CRITICAL] ${critical}`,
    `6-6:\n[severity: critical]\n[NOISE-CRITICAL] ${critical}`,
    '8-8:\n[severity: major]\n[NOISE-MAJOR] Preserve the expected cents rounding.\n\n```diff\n8: -  const rounded = Math.floor(cents)\n8: +  const rounded = Math.round(cents)\n```',
    '10-10:\n[severity: nit]\n[NOISE-NIT] Prefer a shorter fixture comment.',
    '999-999:\n[severity: critical]\n[NOISE-INVALID] This candidate is intentionally outside the changed file.'
  ].join('\n---\n') + '\n---'
  const limit = file === 'limit' ? Array.from({length: 30}, (_, index) => {
    const label = index + 1
    const line = index + 2
    const severity = index >= 27 ? 'critical' : index >= 25 ? 'major' : 'minor'
    const reference = createHash('sha256').update(`fixture line ${label}`).digest('hex')
    return `${line}-${line}:\n[severity: ${severity}]\n[CAP-${label}] Verify this independent fixture line. Reference ${reference}.`
  }).join('\n---\n') + '\n---' : null
  const text = qualityText ?? limit ?? (file === 'noise' ? noise : file
    ? (/^pad-/.test(file) ? 'LGTM!' : `2-2:\n[severity: major]\n[GH330-${file}] ${modelProbe} Verify the fixture rounding boundary.\n---`)
    : `${modelProbe} Synthetic receipt calculation summary.`)
  if (chat) {
    const chunk = { id, object: 'chat.completion.chunk', created: 1, model: data.model }
    const messages = [
      { ...chunk, choices: [{ index: 0, delta: { role: 'assistant', content: text }, finish_reason: null }] },
      { ...chunk, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
        usage: { prompt_tokens: 70, completion_tokens: 12, total_tokens: 82 } }
    ]
    return [200, messages.map(event => 'data: ' + JSON.stringify(event) + '\n\n').join('') + 'data: [DONE]\n\n']
  }
  states.set(id, { file, step })
  const output = tool
    ? [{ ...tool, id: `tool_${serial}`, call_id: `call_${serial}`, status: 'completed' }]
    : [{ id: `msg_${serial}`, type: 'message', role: 'assistant', status: 'completed',
         content: [{ type: 'output_text', text, annotations: [] }] }]
  return [200, {
    id, model: data.model, object: 'response', created_at: 1, status: 'completed', output,
    usage: { input_tokens: 70, output_tokens: 12, total_tokens: 82 }
  }]
}

// Relay only the known test repository's API, GraphQL and identity requests to
// GitHub. Do not log credentials or response bodies. The job still uses real GitHub
// reads/writes; the only synthetic platform response is the selected B21 GET.
async function forwardGitHub(req, res, url, body) {
  const path = url.pathname.slice('/github'.length)
  const repoPath = '/repos/' + process.env.GITHUB_REPOSITORY.toLowerCase()
  const lower = path.toLowerCase()
  if (!(lower === repoPath || lower.startsWith(repoPath + '/') ||
    ['/graphql', '/user', '/rate_limit', '/search/code'].includes(lower))) {
    res.writeHead(404, { 'content-type': 'application/json' }).end('{"message":"Outside the test repository"}')
    return
  }

  const exactPull = repoPath + '/pulls/' + pr.number
  const record = (kind, details) => append('platform.jsonl', {kind, ...details})
  const isRead = req.method === 'GET' && lower.startsWith(repoPath + '/compare/')
  if (platformVariant === 'writes' && isRead && !failedFileRead) {
    failedFileRead = true
    record('probe-file-read', {status: 503, comparison: url.pathname})
    return res.writeHead(503, {'content-type': 'application/json'}).end('{"message":"Synthetic transient file list failure"}')
  }
  const input = body.length > 0 && ['POST', 'PUT'].includes(req.method) ? JSON.parse(body) : {}
  if (platformVariant === 'writes' && req.method === 'POST' && lower === exactPull + '/reviews' && input.comments?.length) {
    record('probe-batch-rejected', {count: input.comments.length})
    return res.writeHead(422, {'content-type': 'application/json'}).end('{"message":"Synthetic rejection of the atomic review batch"}')
  }
  if (platformVariant === 'writes' && req.method === 'POST' && lower === exactPull + '/comments' && input.path === 'probe330/declined.js') {
    record('probe-inline-rejected', {path: input.path, line: input.line})
    return res.writeHead(422, {'content-type': 'application/json'}).end('{"message":"Synthetic rejection for one review anchor"}')
  }
  const mutation = isCommand && lower === '/graphql' && /\bresolveReviewThread\s*\(/.test(input.query ?? '')
  const mutationPath = threadPaths.get(input.variables?.threadId)
  if (mutation && mutationPath === 'probe330/declined.js') {
    record('probe-resolve-refused', {path: mutationPath})
    return res.writeHead(200, {'content-type': 'application/json'}).end(JSON.stringify({
      data: {resolveReviewThread: null},
      errors: [{type: 'FORBIDDEN', message: 'Resource not accessible by integration (synthetic thread refusal)'}]
    }))
  }
  if (mutation) record('probe-resolve-forwarded', {path: mutationPath ?? null})
  const targetConfig = req.method === 'GET' && lower === repoPath + '/contents/.ai-reviewer.yml' &&
    url.searchParams.get('ref') === pr.base.sha
  if (targetConfig && scenario === 'config-error') {
    append('platform.jsonl', { kind: 'config-error', status: 503, base: pr.base.sha })
    res.writeHead(503, { 'content-type': 'application/json' })
      .end('{"message":"GH330 simulated target configuration service failure"}')
    return
  }
  const headers = Object.fromEntries(['authorization', 'accept', 'content-type', 'if-none-match', 'user-agent']
    .filter(name => req.headers[name] != null).map(name => [name, req.headers[name]]))
  const response = await fetch('https://api.github.com' + path + url.search, {
    method: req.method, headers, ...(body.length > 0 && { body }),
    redirect: 'manual', signal: AbortSignal.timeout(30000)
  })
  if (targetConfig) append('platform.jsonl', { kind: 'base-config', status: response.status, base: pr.base.sha })
  if (req.method !== 'GET' && lower.startsWith(repoPath + '/')) {
    let kind = 'other'
    if (lower.endsWith('/reviews')) kind = 'review'
    if (lower.endsWith('/comments')) kind = lower.includes('/pulls/') ? 'inline' : 'create-comment'
    if (lower.startsWith(repoPath + '/issues/comments/')) kind = 'update-comment'
    if (lower.endsWith('/reactions')) kind = 'reaction'
    const payload = body.length > 0 && headers['content-type']?.includes('json') ? JSON.parse(body) : {}
    append('platform.jsonl', {
      kind, status: response.status,
      summary: payload.body?.includes('ai-reviewer:github:summarize') ?? false,
      findings: payload.comments?.length ?? (kind === 'inline' ? 1 : 0)
    })
  }
  const outgoing = Object.fromEntries([...response.headers].filter(([name]) =>
    !['content-encoding', 'content-length', 'transfer-encoding', 'connection'].includes(name)))
  if (outgoing.link) outgoing.link = outgoing.link.replaceAll('https://api.github.com/', 'http://127.0.0.1:8730/github/')

  const buffer = Buffer.from(await response.arrayBuffer())
  if (platformVariant === 'writes' && isRead) record('probe-file-read', {status: response.status, comparison: url.pathname})
  if (isCommand && lower === '/graphql' && !mutation) {
    const data = JSON.parse(buffer.toString()).data
    const threads = data?.repository?.pullRequest?.reviewThreads?.nodes ?? []
    for (const thread of threads) {
      if (thread.id && thread.path) threadPaths.set(thread.id, thread.path)
    }
  }
  res.writeHead(response.status, outgoing).end(buffer)

}

const inventory = new Map()
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1')
    if (req.method === 'GET' && url.pathname === '/inventory') {
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify([...inventory].map(([key, entry]) => ({ key, ...entry }))))
      return
    }
    if (req.method === 'GET' && url.pathname.startsWith('/object/')) {
      const entry = inventory.get(decodeURIComponent(url.pathname.slice(8)))
      if (!entry) { res.writeHead(404).end(); return }
      res.end(readFileSync(join(storage, entry.file)))
      return
    }
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const body = Buffer.concat(chunks)
    if (url.pathname.startsWith('/github/')) {
      await forwardGitHub(req, res, url, body)
      return
    }
    if (url.pathname === usagePath) {
      const { events } = JSON.parse(body)
      append('usage.jsonl', { events: events.map(e => ({
        eventId: e.eventId, model: e.model, inputTokens: e.inputTokens, outputTokens: e.outputTokens
      })) })
      res.writeHead(scenario === 'usage-failure' ? 503 : 204).end()
      return
    }
    if (req.method === 'PUT' && url.pathname.includes('/issue-330/')) {
      const key = decodeURIComponent(url.pathname)
      const file = `object-${readdirSync(storage).length}`
      writeFileSync(join(storage, file), body, { mode: 0o600 })
      inventory.set(key, { file, encoding: req.headers['content-encoding'] ?? null })
      res.writeHead(200).end()
      return
    }
    const chat = url.pathname === '/v1/chat/completions'
    if (!chat && url.pathname !== '/v1/responses') { res.writeHead(404).end(); return }
    const [status, result] = await model(JSON.parse(body), chat)
    if (result === undefined) {
      res.writeHead(200, {'content-type': 'application/json'}).end('{"output": [')
      return
    }
    if (chat && status === 200) res.writeHead(status, { 'content-type': 'text/event-stream' }).end(result)
    else res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(result))
  } catch (error) {
    console.error(error.message)
    res.writeHead(500, { 'content-type': 'application/json' }).end('{"error":{"message":"Fixture service failed"}}')
  }
})
server.listen(8730, '127.0.0.1', () => writeFileSync(join(dir, 'ready'), 'ready'))
