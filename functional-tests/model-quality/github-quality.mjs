import assert from 'node:assert/strict'
import {execFile, execFileSync} from 'node:child_process'
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {promisify} from 'node:util'
import {createResponsesRelay, digestPrompt, maxFixtureRequests} from './responses-relay.mjs'

const run = promisify(execFile)
const mode = process.argv[3] ?? '--mock'
assert.ok(['--mock', '--print-manifest', '--rehearse', '--openai'].includes(mode), 'Unknown fixture mode')
const key = mode === '--openai' ? process.env.RC4_QUALITY_OPENAI_API_KEY?.trim() : 'synthetic-upstream-key'
assert.ok(key, 'The explicitly selected OpenAI mode requires RC4_QUALITY_OPENAI_API_KEY')
const reviewer = resolve(process.argv[2])
const inputDefaults = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e',
  'puts JSON.generate(YAML.safe_load(File.read(ARGV[0])).fetch("inputs").transform_values { |v| v.fetch("default", "").to_s })',
  join(reviewer, 'action.yml')], {encoding: 'utf8', env: {PATH: process.env.PATH}}))
const folder = await mkdtemp(join(tmpdir(), 'rc4-model-quality-'))
const eventFile = join(folder, 'event.json')
const summaryFile = join(folder, 'job-summary.md')
const networkGuard = fileURLToPath(new URL('./loopback-fetch.cjs', import.meta.url))
const project = 'fixture-owner/fixture-repo'
const prefix = '/repos/' + project
const author = {id: 9, login: 'fixture-author', type: 'User'}
const bot = 'fixture-bot'
const reviewerUser = {id: 7, login: bot, type: 'Bot'}

const base = 'b'.repeat(40)
const head = 'a'.repeat(40)
const expectations = new Map([
  ['receipt-settings.mjs', {
    case: 'FT-031',
    line: 3,
    mockFinding: 'The hard-coded API credential should be supplied by configuration or a secret store.',
    topic: /hard.cod|embed|literal|source code|硬编码|写死|明文|固定值/i,
    evidence: /credential|secret|api.?key|token|凭据|密钥|令牌/i,
  }],
  ['receipt-prices.mjs', {
    case: 'FT-032',
    line: 3,
    mockFinding: 'The repeated linear catalog search inside the loop is quadratic for similarly sized inputs. Index prices by SKU in a Map.',
    topic: /repeat|linear|nested|quadratic|O\s*\(|per receipt|for each|重复|线性|平方|复杂度|每(?:次|条|个)/i,
    evidence: /catalog|find|lookup|scan|index|map|目录|商品|查找|搜索|扫描|索引|映射/i,
  }],
])
const sources = new Map(await Promise.all([...expectations.keys()].map(async filename =>
  [filename, await readFile(new URL('./' + filename, import.meta.url), 'utf8')])))
function modelResponse(id, model, text) {
  return {id: 'fixture-response-' + id, object: 'response', model, created_at: 1, status: 'completed',
    output: [{id: 'message-' + id, type: 'message', role: 'assistant', status: 'completed',
      content: [{type: 'output_text', text, annotations: []}]}],
    usage: {input_tokens: 70, output_tokens: 20, total_tokens: 90}}
}

function mockFinding(expected) {
  return expected.line + '-' + expected.line + ':\n[severity: major]\n' + expected.mockFinding + '\n---'
}

const relayMode = mode === '--rehearse' || mode === '--openai'
let relay
if (relayMode) {
  const digests = JSON.parse(await readFile(new URL('./prompt-manifest.json', import.meta.url), 'utf8'))
  const transport = mode === '--rehearse' ? async (endpoint, options) => {
    assert.equal(endpoint, 'https://api.openai.com/v1/responses')
    assert.equal(options.redirect, 'error')
    assert.equal(options.headers.authorization, 'Bearer synthetic-upstream-key')
    const body = JSON.parse(options.body)
    assert.deepEqual(Object.keys(body).sort(),
      ['input', 'instructions', 'max_output_tokens', 'model', 'reasoning', 'store'])
    assert.equal(body.store, false)
    assert.equal(body.max_output_tokens, 2048)
    const file = /Changes made to `([^`]+)` for your review/.exec(body.input)?.[1]
    const expected = expectations.get(file)
    assert.ok(expected, 'Only registered file reviews are forwarded')
    return Response.json(modelResponse(expected.case, body.model, mockFinding(expected)))
  } : undefined
  relay = createResponsesRelay({digests, apiKey: key, transport})
}

function feed() {
  const actor = author
  const modelRequests = []
  let blockedRequests = 0
  const timestamp = new Date().toISOString()
  const baseRef = {sha: base, ref: 'main', repo: {full_name: project}}
  const headRef = {sha: head, ref: 'fixture-head', repo: {full_name: project}}
  const pr = {id: 91, number: 1, title: 'Synthetic receipt application',
    body: 'Adds configuration and subtotal calculation to a synthetic receipt application.', state: 'open', user: author, base: baseRef, head: headRef, merged: false, draft: false}
  const event = {action: 'opened', number: 1, pull_request: pr, sender: actor,
    repository: {name: 'fixture-repo', full_name: project}}
  const comments = []
  const reviews = []
  const findings = []
  const requests = []
  let serial = 100
  const files = [...sources].map(([filename, content]) => {
    const lines = content.trimEnd().split('\n')
    return {filename, status: 'added', additions: lines.length, deletions: 0, changes: lines.length,
      patch: '@@ -0,0 +1,' + lines.length + ' @@\n' + lines.map(line => '+' + line).join('\n') + '\n'}
  })

  const server = createServer(async (request, response) => {
    const {method} = request
    const url = new URL(request.url, 'http://127.0.0.1')
    const route = decodeURIComponent(url.pathname)
    const send = (status, json) => response.writeHead(status, {'content-type': 'application/json'}).end(JSON.stringify(json))
    const pieces = []
    for await (const chunk of request) pieces.push(chunk)
    const raw = Buffer.concat(pieces)
    const data = raw.length ? JSON.parse(raw.toString()) : {}
    requests.push([method, route])
    if (route === '/v1/responses') {
      if (modelRequests.length >= maxFixtureRequests) {
        blockedRequests++
        return send(429, {error: {message: 'The model-quality fixture request limit was reached'}})
      }
      const input = typeof data.input === 'string' ? data.input : JSON.stringify(data.input)
      const file = /Changes made to `([^`]+)` for your review/.exec(input)?.[1]
      const prompt = {file, input, instructions: data.instructions, tools: data.tools ?? []}
      modelRequests.push(prompt)
      const expected = expectations.get(file)
      if (file && relay) {
        const result = await relay.respond(file, data)
        return send(result.status, result.body)
      }
      const output = expected ? mockFinding(expected) : 'The synthetic receipt application changed.\n[TRIAGE]: NEEDS_REVIEW'
      return send(200, modelResponse(modelRequests.length, data.model, output))
    }
    if (route === '/user') return send(200, reviewerUser)
    if (route === '/graphql') {
      return send(200, {data: {repository: {pullRequest: {reviewThreads: {nodes: [], pageInfo: {hasNextPage: false}}}}}})
    }
    const relative = route.slice(prefix.length)
    if (!route.startsWith(prefix + '/')) return send(404, {message: 'Unknown synthetic scope'})
    if (relative === '/pulls/1' || relative === '/issues/1') {
      if (method === 'PATCH') {
        pr.body = data.body
      }
      return send(200, pr)
    }
    if (relative === '/pulls/1/commits') return send(200, url.searchParams.get('page') === '1' ? [{sha: head}] : [])
    if (relative.startsWith('/compare/')) return send(200, {files, commits: [{sha: head}]})
    if (relative === '/pulls/1/files') return send(200, files)
    if (relative.startsWith('/contents/') && url.searchParams.get('ref') === head) {
      const content = sources.get(relative.slice('/contents/'.length))
      if (content) return send(200, {type: 'file', content: Buffer.from(content).toString('base64'), encoding: 'base64'})
    }
    if (relative === '/issues/1/comments') {
      if (method === 'POST') {
        const comment = {id: serial++, user: reviewerUser, body: data.body, created_at: timestamp}
        comments.push(comment)
        return send(201, comment)
      }
      return send(200, comments)
    }
    if (relative.startsWith('/issues/comments/')) {
      const comment = comments.find(item => item.id === Number(relative.split('/')[3]))
      if (!comment) return send(404, {message: 'Unknown synthetic comment'})
      if (method === 'PATCH') comment.body = data.body
      return send(200, comment)
    }
    if (relative === '/pulls/1/comments') return send(200, findings)
    if (relative === '/pulls/1/reviews') {
      if (method === 'POST') {
        const review = {id: serial++, state: 'PENDING', body: data.body, user: reviewerUser}
        reviews.push(review)
        for (const draft of data.comments ?? []) findings.push({...draft, id: serial++, user: reviewerUser, created_at: timestamp})
        return send(200, review)
      }
      return send(200, reviews)
    }
    if (/^\/pulls\/1\/reviews\/\d+\/events$/.test(relative)) {
      const review = reviews.find(item => item.id === Number(relative.split('/')[4]))
      if (!review) return send(404, {message: 'Unknown synthetic review'})
      review.state = 'COMMENTED'
      return send(200, review)
    }
    return send(404, {message: 'Unknown synthetic endpoint'})
  })
  return {event, server, findings, requests, actor, modelRequests, get blockedRequests() { return blockedRequests }}
}

const platform = feed()
try {
  await new Promise((start, fail) => platform.server.listen(0, '127.0.0.1', start).once('error', fail))
  const origin = 'http://127.0.0.1:' + platform.server.address().port
  await writeFile(eventFile, JSON.stringify(platform.event))
  await writeFile(summaryFile, '')
  const model = name => JSON.stringify({provider: 'openai-compatible', name, baseUrl: origin + '/v1',
    apiKeyRef: 'OPENAI_API_KEY'})
  const inputs = {...inputDefaults, bot_github_login: bot, command_ack_reaction: 'none',
    review_simple_changes: 'true', disable_release_notes: 'true', initial_pr_summary_only: 'false',
    enable_dependency_analysis: 'false', enable_web_search: 'false', enable_shell: 'false',
    enable_lint_tools: 'false', openai_retries: '0', debug: 'false'}
  const env = {PATH: process.env.PATH, GITHUB_TOKEN: 'synthetic-github-token',
    GITHUB_API_URL: origin, GITHUB_GRAPHQL_URL: origin + '/graphql', GITHUB_ACTOR: platform.actor.login,
    GITHUB_ACTION: 'model-quality-fixture', GITHUB_EVENT_NAME: 'pull_request',
    GITHUB_REPOSITORY: project, GITHUB_EVENT_PATH: eventFile, GITHUB_STEP_SUMMARY: summaryFile,
    NODE_OPTIONS: '--require=' + networkGuard, FIXTURE_ORIGIN: origin, OPENAI_API_KEY: 'synthetic-model-key',
    AI_REVIEWER_LIGHT_MODEL: model('quality-light'), AI_REVIEWER_HEAVY_MODEL: model('quality-heavy')}
  for (const [key, value] of Object.entries(inputs)) env['INPUT_' + key.toUpperCase()] = value
  await run(process.execPath, [join(reviewer, 'dist/index.js')], {
    env, cwd: folder, timeout: 50_000, maxBuffer: 5 * 1024 ** 2
  })
  const fileCalls = platform.modelRequests.filter(request => request.input.includes('for your review'))
  assert.equal(fileCalls.length, expectations.size, JSON.stringify({requests: platform.requests}))
  assert.equal(platform.blockedRequests, 0, 'Review exceeded the fixture request budget')
  if (relay) {
    assert.deepEqual(relay.attempts, new Set(expectations.keys()))
    assert.deepEqual(relay.completed, new Set(expectations.keys()))
  }
  if (mode === '--print-manifest') {
    console.log(JSON.stringify(Object.fromEntries(fileCalls.map(prompt => [prompt.file, digestPrompt(prompt)])
      .sort(([a], [b]) => a.localeCompare(b))), null, 2))
  }
  assert.ok(platform.modelRequests.every(request =>
    request.tools.every(tool => tool.type === 'function')))
  for (const [path, expected] of expectations) {
    const prompt = fileCalls.find(request => request.input.includes('Changes made to `' + path + '` for your review'))
    assert.ok(prompt, path)
    assert.ok(!prompt.input.includes(expected.mockFinding), 'The fixture must not supply the expected finding')
    const notes = platform.findings.filter(note => note.path === path)
    const matches = notes.filter(note => Number(note.start_line ?? note.line) <= expected.line &&
      Number(note.line) >= expected.line && expected.topic.test(note.body) && expected.evidence.test(note.body))
    if (mode !== '--print-manifest') {
      console.log(JSON.stringify({case: expected.case, mode: mode.slice(2), path, published: notes.length,
        matches: matches.length, modelRequests: platform.modelRequests.length, providerRequests: relay?.attempts.size ?? 0}))
    }
    const matched = mode === '--openai' ? matches.length > 0 : matches.length === 1
    assert.ok(matched, expected.case + ' did not produce its expected line finding')
  }
} finally {
  await new Promise(resolve => platform.server.close(resolve))
  await rm(folder, {recursive: true, force: true})
}
