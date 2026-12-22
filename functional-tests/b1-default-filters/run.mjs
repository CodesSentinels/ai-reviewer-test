import assert from 'node:assert/strict'
import {execFile, execFileSync} from 'node:child_process'
import {appendFile, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {promisify} from 'node:util'

const run = promisify(execFile)
const reviewer = resolve(process.argv[2])
const repo = 'CodesSentinels/ai-reviewer-test'
const token = process.env.B1_GITHUB_TOKEN
assert.ok(token, 'The GitHub job needs a scoped app token')
const event = JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH, 'utf8'))
const pr = event.pull_request
assert.equal(pr.head.repo.full_name, repo)
assert.equal(pr.head.ref, 'test/rc4/b1-default-filters-1222')
assert.equal(pr.base.repo.full_name, repo)
assert.equal(pr.base.ref, 'test/rc4/b1-default-filters-base-1222')

const expectedSource = 'probe330-b1/receipt.mjs'
const exclusions = new Map([
  ['probe330-b1/notes.md', 'B1_MARKDOWN_CONTENT'],
  ['probe330-b1/receipt.test.mjs', 'B1_TEST_SUFFIX_CONTENT'],
  ['probe330-b1/__tests__/receipt.mjs', 'B1_TEST_DIRECTORY_CONTENT'],
])
const marker = '[RC4-B1-CONTROL]'
const bot = 'codesentinel-review-bot[bot]'
const files = await github('/files?per_page=100')
assert.deepEqual(files.map(file => file.filename).sort(), [expectedSource, ...exclusions.keys()].sort())
const originalNotes = await github('/comments?per_page=100')

async function github(path) {
  const response = await fetch(`https://api.github.com/repos/${repo}/pulls/${pr.number}${path}`, {
    headers: {authorization: 'Bearer ' + token, accept: 'application/vnd.github+json'},
    redirect: 'error', signal: AbortSignal.timeout(10_000),
  })
  assert.ok(response.ok, 'GitHub read failed with HTTP ' + response.status)
  return response.json()
}

const requests = []
const modelServer = createServer(async (request, response) => {
  if (request.method !== 'POST' || request.url !== '/v1/responses') {
    return response.writeHead(404).end()
  }
  const buffers = []
  for await (const data of request) buffers.push(data)
  const body = JSON.parse(Buffer.concat(buffers).toString('utf8'))
  const input = typeof body.input === 'string' ? body.input : JSON.stringify(body.input)
  const file = /Changes made to `([^`]+)` for your review/.exec(input)?.[1]
  const text = file === expectedSource
    ? '2-2:\n[severity: major]\n' + marker + ' Confirm the fixed 50-cent deduction in the receipt subtotal.\n---'
    : 'A synthetic receipt calculation changed.\n[TRIAGE]: NEEDS_REVIEW'
  requests.push({file, input})
  response.writeHead(200, {'content-type': 'application/json'}).end(JSON.stringify({
    id: 'b1-response-' + requests.length,
    model: body.model,
    object: 'response',
    created_at: 1,
    status: 'completed',
    output: [{id: 'b1-message-' + requests.length, type: 'message', role: 'assistant',
      status: 'completed', content: [{type: 'output_text', text, annotations: []}]}],
    usage: {input_tokens: 100, output_tokens: 25, total_tokens: 125},
  }))
})

const directory = await mkdtemp(join(tmpdir(), 'rc4-b1-'))
try {
  await new Promise((done, fail) => modelServer.listen(0, '127.0.0.1', done).once('error', fail))
  const origin = 'http://127.0.0.1:' + modelServer.address().port
  const guard = fileURLToPath(new URL('./fetch-guard.cjs', import.meta.url))
  const summary = join(directory, 'review-summary.md')
  await writeFile(summary, '')
  const defaults = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e',
    'puts JSON.generate(YAML.safe_load_file(ARGV[0]).fetch("inputs").transform_values { |v| v.fetch("default", "").to_s })',
    join(reviewer, 'action.yml')], {encoding: 'utf8', env: {PATH: process.env.PATH}}))
  const inputs = {...defaults, bot_github_login: bot, review_simple_changes: 'true', disable_release_notes: 'true',
    initial_pr_summary_only: 'false', enable_dependency_analysis: 'false', openai_retries: '0',
    enable_web_search: 'false', enable_shell: 'false', enable_lint_tools: 'false'}
  const model = name => JSON.stringify({provider: 'openai-compatible', name, baseUrl: origin + '/v1', apiKeyRef: 'OPENAI_API_KEY'})
  const env = {
    PATH: process.env.PATH,
    GITHUB_TOKEN: token,
    GITHUB_REPOSITORY: repo,
    GITHUB_ACTOR: event.sender.login,
    GITHUB_EVENT_NAME: 'pull_request',
    GITHUB_EVENT_PATH: process.env.GITHUB_EVENT_PATH,
    GITHUB_ACTION: 'rc4-b1-filter-fixture',
    GITHUB_STEP_SUMMARY: summary,
    NODE_OPTIONS: '--require=' + guard,
    B1_MODEL_ORIGIN: origin,
    OPENAI_API_KEY: 'b1-fixture-only-model-token',
    AI_REVIEWER_LIGHT_MODEL: model('b1-fixture-light'),
    AI_REVIEWER_HEAVY_MODEL: model('b1-fixture-heavy'),
  }
  for (const [key, value] of Object.entries(inputs)) env['INPUT_' + key.toUpperCase()] = value
  const {stdout} = await run(process.execPath, [join(reviewer, 'dist/index.js')],
    {env, cwd: directory, timeout: 45_000, maxBuffer: 4 * 1024 ** 2})

  const fileRequests = requests.filter(request => request.file)
  assert.deepEqual(fileRequests.map(request => request.file), [expectedSource],
    'Exactly one ordinary source file should reach file review')
  assert.ok(fileRequests[0].input.includes('B1_RECEIPT_CALCULATION'))
  for (const [file, content] of exclusions) {
    assert.ok(stdout.includes('skip for excluded path: ' + file), 'Expected the default exclusion of ' + file)
    assert.ok(requests.every(request => !request.input.includes(content)), 'Excluded content reached the model: ' + file)
  }
  const originalIds = new Set(originalNotes.map(note => note.id))
  const notes = (await github('/comments?per_page=100'))
    .filter(note => note.user.login === bot && !originalIds.has(note.id))
  assert.deepEqual(notes.map(note => note.path), [expectedSource], 'Expected one new real GitHub line comment')
  const note = notes[0]
  assert.equal(note.line ?? note.original_line, 2)
  assert.ok(note.body.includes(marker))
  const result = [
    '## B1 default review filters',
    '',
    '| File | Result |',
    '| --- | --- |',
    ...[...exclusions].map(([file]) => `| \`${file}\` | Excluded before model review |`),
    `| \`${expectedSource}\` | Reviewed and [line comment published](${note.html_url}) |`,
    '',
    'The reviewer used the pinned rc.4 bundle and a deterministic loopback model.',
  ].join('\n') + '\n'
  await appendFile(process.env.GITHUB_STEP_SUMMARY, result)
  console.log(JSON.stringify({case: 'B1', pr: pr.number, reviewed: expectedSource,
    excluded: [...exclusions.keys()], comment: note.html_url}))
} finally {
  await new Promise(done => modelServer.close(done))
  await rm(directory, {recursive: true, force: true})
}
