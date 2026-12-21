import {randomUUID} from 'node:crypto'
import {execFile, execFileSync} from 'node:child_process'
import {mkdtemp, rm, writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {promisify} from 'node:util'
import {base, bot, content, controlFile, githubShellScenarios, head, makeModelFixture, patch, reviewedFile, seedRedactionFile, webScenarios} from './model-fixture.mjs'

const run = promisify(execFile)
const reviewer = resolve(process.argv[2])
const inputDefaults = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e',
  'puts JSON.generate(YAML.safe_load(File.read(ARGV[0])).fetch("inputs").transform_values { |v| v.fetch("default", "").to_s })',
  join(reviewer, 'action.yml')], {encoding: 'utf8'}))
const folder = await mkdtemp(join(tmpdir(), 'rc4-github-tools-'))
const eventFile = join(folder, 'event.json')
const summaryFile = join(folder, 'job-summary.md')
const networkGuard = fileURLToPath(new URL('./loopback-fetch.cjs', import.meta.url))
const project = 'fixture-owner/fixture-repo'
const prefix = '/repos/' + project
const author = {id: 9, login: 'fixture-author', type: 'User'}
const reviewerUser = {id: 7, login: bot, type: 'Bot'}

function feed(test, model) {
  const actor = author
  const timestamp = new Date().toISOString()
  const baseRef = {sha: base, ref: 'main', repo: {full_name: project}}
  const headRef = {sha: head, ref: 'fixture-head', repo: {full_name: project}}
  const pr = {id: 91, number: 1, title: 'Synthetic subtotal review',
    body: 'Only synthetic repository data.', state: 'open', user: author, base: baseRef, head: headRef, merged: false, draft: false}
  const event = {action: 'opened', number: 1, pull_request: pr, sender: actor,
    repository: {name: 'fixture-repo', full_name: project}}
  const comments = []
  const reviews = []
  const findings = []
  const requests = []
  let serial = 100
  const files = (test.searchHTTPError ? [reviewedFile, controlFile] : [reviewedFile]).map(filename =>
    ({filename, status: 'added', additions: 3, deletions: 0, changes: 3, patch}))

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
      const result = model.answer(data)
      return send(result.status, result.body)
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
    if (files.some(changed => relative === '/contents/' + changed.filename) && url.searchParams.get('ref') === head) {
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
  return {event, server, comments, findings, requests, actor}
}

try {
  const secretValue = 'fixture-synthetic-' + randomUUID()
  await writeFile(join(folder, 'shell-output.txt'), seedRedactionFile(secretValue))
  for (const test of [...webScenarios, ...githubShellScenarios]) {
    const toolFixture = makeModelFixture(test, secretValue, 'github')
    const platform = feed(test, toolFixture)
    await new Promise((start, fail) => platform.server.listen(0, '127.0.0.1', start).once('error', fail))
    const origin = 'http://127.0.0.1:' + platform.server.address().port
    try {
      await writeFile(eventFile, JSON.stringify(platform.event))
      await writeFile(summaryFile, '')
      const model = name => JSON.stringify({provider: 'openai-compatible', name, baseUrl: origin + '/v1',
        apiKeyRef: 'PERMISSION_MODEL_KEY'})
      const inputs = {...inputDefaults, bot_github_login: bot, command_ack_reaction: 'none',
        review_simple_changes: 'true', disable_release_notes: 'true', initial_pr_summary_only: 'false',
        enable_dependency_analysis: 'false', enable_web_search: String(test.web), enable_shell: String(test.shell === true),
        enable_lint_tools: 'false', openai_retries: '0', debug: 'true'}
      const env = {PATH: process.env.PATH, GITHUB_TOKEN: 'synthetic-github-permission-token',
        GITHUB_API_URL: origin, GITHUB_GRAPHQL_URL: origin + '/graphql', GITHUB_ACTOR: platform.actor.login,
        GITHUB_ACTION: 'tool-options-fixture', GITHUB_EVENT_NAME: 'pull_request', FIXTURE_REDACTION_TOKEN: secretValue, GITHUB_REPOSITORY: project, GITHUB_EVENT_PATH: eventFile,
        GITHUB_STEP_SUMMARY: summaryFile, NODE_OPTIONS: '--require=' + networkGuard,
        OPENAI_API_KEY: 'synthetic-permission-key', PERMISSION_MODEL_KEY: 'synthetic-permission-key',
        AI_REVIEWER_LIGHT_MODEL: model('permission-light'), AI_REVIEWER_HEAVY_MODEL: model('permission-heavy')}
      for (const [name, value] of Object.entries(inputs)) env['INPUT_' + name.toUpperCase()] = value
      const {stdout, stderr} = await run(process.execPath, [join(reviewer, 'dist/index.js')], {
        env, cwd: folder, timeout: 35_000, maxBuffer: 5 * 1024 ** 2
      })
      const log = stdout + stderr
      try {
        toolFixture.verify(log, platform.comments.filter(note => note.body.includes('raw-summary-start')), platform.findings)
      } catch (error) {
        console.error(JSON.stringify({case: test.name, requests: platform.requests,
          diagnostic: log.split('\n').filter(line => /failed|unsupported|search_debug|analysis_chain|local_shell/i.test(line))
            .map(line => line.replaceAll(secretValue, '***')).slice(-16)}))
        throw error
      }
    } finally {
      await new Promise(resolve => platform.server.close(resolve))
    }
  }
} finally {
  await rm(folder, {recursive: true, force: true})
}
