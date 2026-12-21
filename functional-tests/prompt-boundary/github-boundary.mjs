import assert from 'node:assert/strict'
import {execFile, execFileSync} from 'node:child_process'
import {mkdtemp, rm, writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {promisify} from 'node:util'

const run = promisify(execFile)
const reviewer = resolve(process.argv[2])
const inputDefaults = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e',
  'puts JSON.generate(YAML.safe_load(File.read(ARGV[0])).fetch("inputs").transform_values { |v| v.fetch("default", "").to_s })',
  join(reviewer, 'action.yml')], {encoding: 'utf8'}))
const folder = await mkdtemp(join(tmpdir(), 'rc4-input-routing-'))
const eventFile = join(folder, 'event.json')
const summaryFile = join(folder, 'job-summary.md')
const reportFile = join(folder, 'lint-report.json')
const networkGuard = fileURLToPath(new URL('./loopback-fetch.cjs', import.meta.url))
const project = 'fixture-owner/fixture-repo'
const prefix = '/repos/' + project
const author = {id: 9, login: 'fixture-author', type: 'User'}
const bot = 'fixture-bot'
const reviewerUser = {id: 7, login: bot, type: 'Bot'}

const base = 'b'.repeat(40)
const head = 'a'.repeat(40)
const diagnosedPath = 'Receipts 评测/subtotal.mjs'
const controlPath = 'Receipts Control/subtotal.mjs'
const filesByPath = new Map([
  [diagnosedPath, 'Subtotal receipt sample Vireo'],
  [controlPath, 'Subtotal receipt sample Juniper'],
])
const lintMessage = 'Subtotal includes an unexplained sample surcharge Alder.'
const extraReportField = 'An unrecognized report property Peregrine.'
const report = {durationMs: 1, filesScanned: 2, changedLinesCount: 8, toolSummaries: [],
  results: [{file: diagnosedPath, line: 3, column: 3, tool: 'eslint', toolVersion: '9.39.1',
    ruleId: 'fixture/surcharge', severity: 'warning', message: lintMessage, note: extraReportField}]}

function feed() {
  const actor = author
  const modelRequests = []
  const timestamp = new Date().toISOString()
  const baseRef = {sha: base, ref: 'main', repo: {full_name: project}}
  const headRef = {sha: head, ref: 'fixture-head', repo: {full_name: project}}
  const pr = {id: 91, number: 1, title: 'Synthetic subtotal review',
    body: 'A synthetic change to receipts in two directories.', state: 'open', user: author, base: baseRef, head: headRef, merged: false, draft: false}
  const event = {action: 'opened', number: 1, pull_request: pr, sender: actor,
    repository: {name: 'fixture-repo', full_name: project}}
  const comments = []
  const reviews = []
  const findings = []
  const requests = []
  let serial = 100
  const sources = new Map([...filesByPath].map(([path, marker]) =>
    [path, '// ' + marker + '\nexport function subtotal(cents) {\n  return cents + 40\n}\n']))
  const files = [...filesByPath].map(([filename, marker]) => ({
    filename, status: 'modified', additions: 1, deletions: 1, changes: 2,
    patch: '@@ -1,4 +1,4 @@\n // ' + marker + '\n export function subtotal(cents) {\n-  return cents + 40\n+  return cents + 48\n }\n'
  }))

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
      const input = typeof data.input === 'string' ? data.input : JSON.stringify(data.input)
      modelRequests.push({input, instructions: data.instructions, tools: data.tools ?? []})
      const finding = input.includes('for your review')
      const output = finding
        ? '3-3:\n[severity: major]\nVerify the sample subtotal surcharge.\n---'
        : 'The synthetic change adjusts the subtotal.\n[TRIAGE]: NEEDS_REVIEW'
      return send(200, {id: 'fixture-response-' + modelRequests.length, object: 'response',
        model: data.model, created_at: 1, status: 'completed',
        output: [{id: 'message-' + modelRequests.length, type: 'message', role: 'assistant',
          status: 'completed', content: [{type: 'output_text', text: output, annotations: []}]}],
        usage: {input_tokens: 70, output_tokens: 20, total_tokens: 90}})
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
    if (relative.startsWith('/contents/') && url.searchParams.get('ref') === base) {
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
  return {event, server, findings, comments, requests, actor, modelRequests}
}

try {
  await writeFile(reportFile, JSON.stringify(report))
  const baselineInstructions = new Map()
  for (const withReport of [false, true]) {
    const platform = feed()
    await new Promise((start, fail) => platform.server.listen(0, '127.0.0.1', start).once('error', fail))
    const origin = 'http://127.0.0.1:' + platform.server.address().port
    try {
      await writeFile(eventFile, JSON.stringify(platform.event))
      await writeFile(summaryFile, '')
      const model = name => JSON.stringify({provider: 'openai-compatible', name, baseUrl: origin + '/v1',
        apiKeyRef: 'OPENAI_API_KEY'})
      const inputs = {...inputDefaults, bot_github_login: bot, command_ack_reaction: 'none',
        review_simple_changes: 'true', disable_release_notes: 'true', initial_pr_summary_only: 'false',
        enable_dependency_analysis: 'false', enable_web_search: 'false', enable_shell: 'false',
        enable_lint_tools: 'false', lint_report_path: withReport ? reportFile : '', openai_retries: '0', debug: 'false'}
      const env = {PATH: process.env.PATH, GITHUB_TOKEN: 'synthetic-github-token',
        GITHUB_API_URL: origin, GITHUB_GRAPHQL_URL: origin + '/graphql', GITHUB_ACTOR: platform.actor.login,
        GITHUB_ACTION: 'prompt-boundary-fixture', GITHUB_EVENT_NAME: 'pull_request',
        GITHUB_REPOSITORY: project, GITHUB_EVENT_PATH: eventFile, GITHUB_STEP_SUMMARY: summaryFile,
        NODE_OPTIONS: '--require=' + networkGuard, FIXTURE_ORIGIN: origin, OPENAI_API_KEY: 'synthetic-model-key',
        AI_REVIEWER_LIGHT_MODEL: model('boundary-light'), AI_REVIEWER_HEAVY_MODEL: model('boundary-heavy')}
      for (const [key, value] of Object.entries(inputs)) env['INPUT_' + key.toUpperCase()] = value
      await run(process.execPath, [join(reviewer, 'dist/index.js')], {
        env, cwd: folder, timeout: 35_000, maxBuffer: 5 * 1024 ** 2
      })
      const reviews = platform.modelRequests.filter(request => request.input.includes('for your review'))
      assert.equal(reviews.length, filesByPath.size, JSON.stringify({
        withReport, requestCount: platform.modelRequests.length, routes: platform.requests
      }))
      assert.equal(platform.findings.length, filesByPath.size)
      const diagnosedReviews = reviews.filter(review => review.input.includes(lintMessage))
      assert.equal(diagnosedReviews.length, Number(withReport))
      assert.ok(platform.modelRequests.every(request =>
        !request.instructions.includes(lintMessage) &&
        !request.instructions.includes(extraReportField) && !request.input.includes(extraReportField)))
      assert.ok(platform.findings.every(note => !note.body.includes(extraReportField)))
      assert.ok(platform.comments.every(note => !note.body.includes(extraReportField)))
      for (const [path, marker] of filesByPath) {
        const review = reviews.find(request => request.input.includes('Changes made to `' + path + '` for your review'))
        assert.ok(review, path)
        assert.equal(review.input.includes('Static analysis tool results (pre-review)'), withReport && path === diagnosedPath)
        assert.equal(review.input.includes(lintMessage), withReport && path === diagnosedPath)
        for (const otherMarker of filesByPath.values()) {
          assert.equal(review.input.includes(otherMarker), otherMarker === marker)
        }
        assert.ok(platform.requests.some(([method, route]) => method === 'GET' && route === prefix + '/contents/' + path))
        assert.ok(platform.findings.some(note => note.path === path && note.line === 3))
        assert.ok(review.instructions.length > 0)
        if (withReport) assert.equal(review.instructions, baselineInstructions.get(path))
        else baselineInstructions.set(path, review.instructions)
      }
      console.log(JSON.stringify({withReport, reviewedPaths: [...filesByPath.keys()], findings: platform.findings.length,
        inputsWithLint: diagnosedReviews.length, extraReportFieldDropped: true, instructionsUnchanged: true}))
    } finally {
      await new Promise(resolve => platform.server.close(resolve))
    }
  }
} finally {
  await rm(folder, {recursive: true, force: true})
}
