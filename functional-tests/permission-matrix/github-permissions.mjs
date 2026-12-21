import assert from 'node:assert/strict'
import {execFile, execFileSync} from 'node:child_process'
import {mkdtemp, rm, writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {promisify} from 'node:util'
import {base, bot, cases, check, content, file, head, marker, patch} from './cases.mjs'

const run = promisify(execFile)
const reviewer = resolve(process.argv[2])
const inputDefaults = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e',
  'puts JSON.generate(YAML.safe_load(File.read(ARGV[0])).fetch("inputs").transform_values { |v| v.fetch("default", "").to_s })',
  join(reviewer, 'action.yml')], {encoding: 'utf8'}))
const folder = await mkdtemp(join(tmpdir(), 'rc4-github-permissions-'))
const eventFile = join(folder, 'event.json')
const summaryFile = join(folder, 'job-summary.md')
const networkGuard = fileURLToPath(new URL('./loopback-fetch.cjs', import.meta.url))
const project = 'fixture-owner/fixture-repo'
const prefix = '/repos/' + project
const author = {id: 9, login: 'fixture-author', type: 'User'}
const reviewerUser = {id: 7, login: bot, type: 'Bot'}
const state = (platform, value) => [
  '<!-- ai-reviewer:' + platform + ':review-state-start -->',
  'state: ' + value,
  '<!-- ai-reviewer:' + platform + ':review-state-end -->'
].join('\n')
const foreignBlock = state('gitlab', 'paused')
const oldBody = ['Marker isolation fixture', foreignBlock, state('github', 'active')].join('\n\n')
const expectedBody = oldBody.replace(state('github', 'active'), state('github', 'paused'))
const foreignSummary = [
  '<!-- ai-reviewer:gitlab:summarize -->',
  'Original foreign summary',
  '<!-- ai-reviewer:gitlab:raw-summary-start -->',
  '<!--',
  'Foreign summary marker fixture',
  '-->',
  '<!-- ai-reviewer:gitlab:raw-summary-end -->'
].join('\n')
const summaryMarker = '<!-- ai-reviewer:github:raw-summary-start -->'

function feed(test) {
  const actor = {id: test.actor === author.login ? author.id : 12, login: test.actor, type: 'User'}
  const timestamp = new Date().toISOString()
  const baseRef = {sha: base, ref: 'main', repo: {full_name: project}}
  const headRef = {sha: head, ref: 'fixture-head', repo: {full_name: project}}
  const pr = {id: 91, number: 1, title: 'Synthetic subtotal review',
    body: oldBody, state: 'open', user: author, base: baseRef, head: headRef, merged: false, draft: false}
  if (['review', 'resume'].includes(test.command)) {
    pr.body += '\n<!-- ai-reviewer:github:review-state-start -->\nstate: paused\n<!-- ai-reviewer:github:review-state-end -->'
  }
  const original = {id: 99, body: '@ai-reviewer ' + test.command, user: actor, created_at: timestamp}
  const event = {action: 'created', issue: {...pr, pull_request: {url: 'http://127.0.0.1/fixture-pull'}},
    comment: original, sender: actor, repository: {name: 'fixture-repo', full_name: project}}
  const comments = [original, {id: 75, body: foreignSummary, user: reviewerUser, created_at: timestamp}]
  const reviews = []
  const findings = []
  const requests = []
  let modelCalls = 0
  let descriptionWrites = 0
  let resolvedThreads = 0
  let serial = 100
  const changed = {filename: file, status: 'added', additions: 3, deletions: 0, changes: 3, patch}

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
      modelCalls++
      const prompt = JSON.stringify(data.input ?? '')
      const text = prompt.includes('for your review')
        ? '2-2:\n[severity: major]\n' + marker + ' Check the subtotal.\n---'
        : 'Synthetic subtotal change.\n[TRIAGE]: NEEDS_REVIEW'
      return send(200, {id: 'resp_' + serial++, model: data.model, object: 'response', created_at: 1,
        status: 'completed', output: [{type: 'message', role: 'assistant', status: 'completed',
          content: [{type: 'output_text', text, annotations: []}]}],
        usage: {input_tokens: 60, output_tokens: 14, total_tokens: 74}})
    }
    if (route === '/user') return send(200, reviewerUser)
    if (route === '/graphql') {
      if (/resolveReviewThread/.test(data.query ?? '')) resolvedThreads++
      return send(200, {data: {repository: {pullRequest: {reviewThreads: {nodes: [], pageInfo: {hasNextPage: false}}}}}})
    }
    const relative = route.slice(prefix.length)
    if (!route.startsWith(prefix + '/')) return send(404, {message: 'Unknown synthetic scope'})
    if (relative === '/collaborators/' + actor.login + '/permission') {
      if (test.role === 'failure') return send(403, {message: 'Synthetic permission query denied'})
      if (test.role === 'missing') return send(404, {message: 'Synthetic permission query unavailable'})
      return send(200, {user: actor, role_name: test.role, permission: test.role === 'triage' ? 'read' : test.role})
    }
    if (relative === '/pulls/1' || relative === '/issues/1') {
      if (method === 'PATCH') {
        descriptionWrites++
        pr.body = data.body
      }
      return send(200, pr)
    }
    if (relative === '/pulls/1/commits') return send(200, url.searchParams.get('page') === '1' ? [{sha: head}] : [])
    if (relative.startsWith('/compare/')) return send(200, {files: [changed], commits: [{sha: head}]})
    if (relative === '/pulls/1/files') return send(200, [changed])
    if (relative === '/contents/' + file && url.searchParams.get('ref') === head) {
      return send(200, {type: 'file', content: Buffer.from(content).toString('base64'), encoding: 'base64'})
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
  return {event, server, comments, findings, requests, actor,
    stats: () => ({modelCalls, descriptionWrites, resolvedThreads, exactExpectedBody: pr.body === (test.effect === 'pause' ? expectedBody : oldBody)})}
}

try {
  for (const test of cases.filter(test => ['write-pause', 'author-summary'].includes(test.name))) {
    const platform = feed(test)
    await new Promise((start, fail) => platform.server.listen(0, '127.0.0.1', start).once('error', fail))
    const origin = 'http://127.0.0.1:' + platform.server.address().port
    try {
      await writeFile(eventFile, JSON.stringify(platform.event))
      await writeFile(summaryFile, '')
      const model = name => JSON.stringify({provider: 'openai-compatible', name, baseUrl: origin + '/v1',
        apiKeyRef: 'PERMISSION_MODEL_KEY'})
      const inputs = {...inputDefaults, bot_github_login: bot, command_ack_reaction: 'none',
        review_simple_changes: 'true', disable_release_notes: 'true', initial_pr_summary_only: 'false',
        enable_dependency_analysis: 'false', enable_web_search: 'false', enable_shell: 'false',
        enable_lint_tools: 'false', openai_retries: '0', debug: 'true'}
      const env = {PATH: process.env.PATH, GITHUB_TOKEN: 'synthetic-github-permission-token',
        GITHUB_API_URL: origin, GITHUB_GRAPHQL_URL: origin + '/graphql', GITHUB_ACTOR: platform.actor.login,
        GITHUB_ACTION: 'permission-matrix-fixture', GITHUB_EVENT_NAME: 'issue_comment', GITHUB_REPOSITORY: project, GITHUB_EVENT_PATH: eventFile,
        GITHUB_STEP_SUMMARY: summaryFile, NODE_OPTIONS: '--require=' + networkGuard,
        OPENAI_API_KEY: 'synthetic-permission-key', PERMISSION_MODEL_KEY: 'synthetic-permission-key',
        AI_REVIEWER_LIGHT_MODEL: model('permission-light'), AI_REVIEWER_HEAVY_MODEL: model('permission-heavy')}
      for (const [name, value] of Object.entries(inputs)) env['INPUT_' + name.toUpperCase()] = value
      const {stdout, stderr} = await run(process.execPath, [join(reviewer, 'dist/index.js')], {
        env, timeout: 35_000, maxBuffer: 5 * 1024 ** 2
      })
      const log = stdout + stderr
      const outcome = /commentEvent dispatcher outcome: (\{[^\n]*\})/.exec(log)?.[1]
      const observed = outcome ? JSON.parse(outcome) : {}
      const lookup = prefix + '/collaborators/' + platform.actor.login + '/permission'
      const replies = platform.comments.filter(note => note.body.includes('cmd-reply:99:' + test.command))
      const record = {name: test.name, role: test.role, checked: platform.requests.some(([, route]) => route === lookup),
        executed: observed.kind === 'executed', allowed: observed.ok === true,
        queryFailed: /fail closed/i.test(log), diagnosticReply: replies.some(note => note.body.includes('查询失败')),
        replies: replies.length, summaries: platform.comments.filter(note => note.body.includes(summaryMarker)).length,
        lineFindings: platform.findings.filter(note => note.body.includes(marker)).length,
        foreignSummaryUnchanged: platform.comments.find(note => note.id === 75)?.body === foreignSummary, ...platform.stats()}
      console.log(JSON.stringify(record))
      try {
        check(test, record)
        assert.equal(record.exactExpectedBody, true)
        assert.equal(record.foreignSummaryUnchanged, true)
      } catch (error) {
        console.error(JSON.stringify({case: test.name, requests: platform.requests, diagnostic: log.split('\n')
          .filter(line => /dispatcher outcome|failed|unsupported|no changed|aborted/i.test(line)).slice(-10)}))
        throw error
      }
    } finally {
      await new Promise(resolve => platform.server.close(resolve))
    }
  }
} finally {
  await rm(folder, {recursive: true, force: true})
}
