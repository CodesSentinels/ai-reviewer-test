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
  const dependency = file === 'dependency' ? [
    '3-3:\n[severity: major]\n[DEP-VALID] Verify the multiplier for this basis-points calculation.',
    '20-20:\n[severity: critical]\n[DEP-UNCHANGED] This existing line is outside the diff.',
    '999-999:\n[severity: critical]\n[DEP-MISSING] This line is past the end of the file.'
  ].join('\n---\n') + '\n---' : null
  const descriptions = {
    'changed-signature': {caller: 'contract-caller.vue', previous: 'calculatePrice(cents)', updated: 'calculatePrice(cents, taxBasisPoints)',
      range: '1-1', label: 'SIGNATURE', explanation: 'The Vue caller still supplies only cents. The new tax basis points argument changes its result.'},
    'changed-return': {caller: 'contract-return-caller.js', previous: 'return cents + 25', updated: 'return {currency:',
      range: '2-2', label: 'RETURN', explanation: 'The formatter adds a number to the return value. The new object breaks that caller contract.'},
    'optional-module': {caller: 'optional-probe-caller.js', previous: "return import('./optional-present.js')",
      updated: "return import('./optional-fixture-missing.js')", range: '2-2', label: 'OPTIONAL',
      explanation: 'A missing optional provider can lead to the default behavior. Preserve the default fallback.'}
  }
  const contract = descriptions[file]
  let contractText
  if (contract) {
    const {caller, previous, updated, range, label, explanation} = contract
    const includes = snippet => message.includes(snippet)
    const ownCaller = includes(caller)
    const otherModeCaller = file === 'optional-module'
      ? /contract-caller\.vue|contract-return-caller\.js/.test(message)
      : includes('optional-probe-caller.js')
    append('model.jsonl', {kind: 'dependency-contract', file, ownCaller, otherModeCaller,
      previous: includes(previous), updated: includes(updated)})
    contractText = ownCaller && includes(updated) ? range + ':\n[severity: major]\n[XDEP-' + label + '] ' + explanation + '\n---' : 'LGTM!'
  }
  const text = contractText ?? dependency ?? limit ?? (file === 'noise' ? noise : file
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
  res.writeHead(response.status, outgoing).end(Buffer.from(await response.arrayBuffer()))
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
    if (chat && status === 200) res.writeHead(status, { 'content-type': 'text/event-stream' }).end(result)
    else res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(result))
  } catch (error) {
    console.error(error.message)
    res.writeHead(500, { 'content-type': 'application/json' }).end('{"error":{"message":"Fixture service failed"}}')
  }
})
server.listen(8730, '127.0.0.1', () => writeFileSync(join(dir, 'ready'), 'ready'))
