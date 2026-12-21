import assert from 'node:assert/strict'

export const base = 'b'.repeat(40)
export const head = 'a'.repeat(40)
export const reviewedFile = 'subtotal.mjs'
export const controlFile = 'control.mjs'
export const content = 'export function subtotal(cents) {\n  return cents + 48\n}\n'
export const patch = '@@ -0,0 +1,3 @@\n+' + content.trimEnd().replaceAll('\n', '\n+') + '\n'
export const bot = 'fixture-bot'

const searchQuery = 'rounding integer cents'
const sourceURL = 'https://documentation.example.invalid/rounding/concrete-page'
const finding = '[TOOL-FIXTURE] Verify the subtotal rounding.'
const syntheticMarker = 'RC4_TOOL_FILE_OUTPUT'
const stdoutMarker = 'rc4-tool-fixture-stdout'
const timeoutMS = 110
const outputLimit = 128

export const webScenarios = [
  {name: 'search-enabled', web: true, searchStatus: 'completed'},
  {name: 'search-disabled', web: false},
  {name: 'search-failed-result', web: true, searchStatus: 'failed'},
  {name: 'search-http-error', web: true, searchHTTPError: true},
]

export const githubShellScenarios = [
  {name: 'shell-enabled', web: false, shell: true, exercise: 'output'},
  {name: 'shell-limits', web: false, shell: true, exercise: 'limits'},
  {name: 'shell-redaction', web: false, shell: true, exercise: 'redaction'},
]
export const gitlabShellScenario = {name: 'gitlab-shell-policy', web: false, shell: true}

function searchReference(id, status) {
  return {id, type: 'web_search_call', status,
    ...(status === 'completed' && {action: {type: 'search', queries: [searchQuery], sources: [
      {type: 'url', url: sourceURL, title: 'Synthetic rounding reference'}
    ]}})}
}

function shellFixture(kind) {
  if (kind === 'output') return {commands: ["printf 'rc4-tool-fixture-stdout'"], timeout_ms: 1000, max_output_length: 1024}
  if (kind === 'limits') return {commands: ["printf '" + 'safe-output-'.repeat(72) + "'", 'sleep 2'],
    timeout_ms: timeoutMS, max_output_length: outputLimit}
  return {commands: ['cat ./shell-output.txt'], timeout_ms: 1000, max_output_length: 1024}
}

export function makeModelFixture(test, secretValue, platform) {
  const allowedShell = platform === 'github' && test.shell === true
  const records = {files: [], shellOutputs: []}
  let seq = 1
  function answer(request) {
    const id = 'resp_tool_' + seq++
    const input = typeof request.input === 'string' ? request.input : JSON.stringify(request.input)
    const output = []
    let text = 'The synthetic change adjusts the subtotal.\n[TRIAGE]: NEEDS_REVIEW'
    const reviewFile = /Changes made to `([^`]+)` for your review/.exec(input)?.[1]
    const tools = (request.tools ?? []).map(tool => tool.type)
    if (Array.isArray(request.input)) {
      records.shellOutputs.push(...request.input.filter(item => item.type === 'shell_call_output')
        .flatMap(item => item.output ?? []))
      text = '2-2:\n[severity: major]\n' + finding + '\n---'
    } else if (reviewFile) {
      records.files.push({file: reviewFile, web: tools.includes('web_search'), shell: tools.includes('shell'),
        sourcesRequested: (request.include ?? []).includes('web_search_call.action.sources')})
      if (test.searchHTTPError && reviewFile === reviewedFile && tools.includes('web_search')) {
        return {status: 400, body: {error: {message: 'Synthetic provider search unavailable', type: 'invalid_request_error'}}}
      }
      if (test.searchStatus) output.push(searchReference('ws_' + id, test.searchStatus))
      if (test.exercise && allowedShell && tools.includes('shell')) {
        text = ''
        output.push({id: 'shell_' + id, type: 'shell_call', status: 'completed',
          call_id: 'call_' + id, action: shellFixture(test.exercise)})
      } else {
        text = '2-2:\n[severity: major]\n' + finding + '\n---'
      }
    }
    if (text) output.push({id: 'msg_' + id, type: 'message', role: 'assistant', status: 'completed',
      content: [{type: 'output_text', text, annotations: []}]})
    return {status: 200, body: {id, object: 'response', model: request.model, created_at: 1, status: 'completed', output,
      usage: {input_tokens: 70, output_tokens: 20, total_tokens: 90}}}
  }

  function verify(log, summaries, findings) {
    const stage = records.files.filter(item => item.file === reviewedFile)
    const result = {
      test: test.name, reviewRequests: stage.length, searchAdvertised: stage.some(item => item.web),
      sourcesRequested: stage.some(item => item.sourcesRequested), shellAdvertised: stage.some(item => item.shell),
      summary: summaries.length, findings: findings.map(note => note.path),
      searchEvidence: findings.some(note => note.body.includes('documentation.example.invalid')),
      fullURLPublished: findings.some(note => note.body.includes(sourceURL)),
      searchingFailed: /status: failed/.test(log),
      providerFailure: /Synthetic provider search unavailable/.test(log),
      shellExecution: /\[local_shell\] executing command/.test(log),
      outputs: records.shellOutputs.map(item => ({length: (item.stdout ?? '').length + (item.stderr ?? '').length,
        type: item.outcome?.type, expectedText: (item.stdout ?? '').includes(stdoutMarker),
        fakeValueExposed: (item.stdout ?? '').includes(secretValue) || (item.stderr ?? '').includes(secretValue),
        maskedFixture: (item.stdout ?? '').includes(syntheticMarker + ' ***')}))
    }
    console.log(JSON.stringify(result))
    assert.ok(stage.length > 0, test.name + ' should reach the file review model')
    assert.equal(result.searchAdvertised, test.web, test.name + ' web search tools')
    assert.equal(result.sourcesRequested, test.web, test.name + ' search metadata request')
    assert.equal(result.shellAdvertised, allowedShell, test.name + ' shell tool')
    assert.equal(result.shellExecution, allowedShell, test.name + ' ordinary runtime shell calls')
    assert.equal(result.summary, 1, test.name + ' should keep a summary')
    assert.equal(result.fullURLPublished, false, test.name + ' must not publish the full fixture source URL')
    if (test.searchStatus === 'completed') assert.equal(result.searchEvidence, true)
    else assert.equal(result.searchEvidence, false)
    if (test.searchStatus === 'failed') assert.equal(result.searchingFailed, true)
    if (test.searchHTTPError) {
      assert.equal(result.providerFailure, true)
      assert.ok(result.findings.includes(controlFile))
    } else {
      assert.ok(result.findings.includes(reviewedFile))
    }
    if (!allowedShell) assert.equal(result.outputs.length, 0)
    else if (test.exercise === 'output') assert.equal(result.outputs[0]?.expectedText, true)
    else if (test.exercise === 'limits') {
      assert.ok(result.outputs.some(item => item.type === 'timeout'))
      assert.ok(result.outputs.some(item => item.type === 'exit' && item.length > 0 && item.length < 256))
      assert.ok(result.outputs.reduce((sum, item) => sum + item.length, 0) <= outputLimit)
    } else {
      assert.equal(result.outputs[0]?.fakeValueExposed, false)
      assert.equal(result.outputs[0]?.maskedFixture, true)
      assert.equal(log.includes(secretValue), false)
      assert.equal(findings.some(note => note.body.includes(secretValue)), false)
    }
  }

  return {answer, verify}
}

export function seedRedactionFile(value) {
  return syntheticMarker + ' ' + value + '\n'
}
