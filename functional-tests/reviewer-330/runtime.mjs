import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const output = process.env.EVIDENCE
const reviewer = join(process.env.REVIEWER, 'dist/index.js')
const injection = fileURLToPath(new URL('./runtime-inject.cjs', import.meta.url))
const defaults = JSON.parse(readFileSync(join(output, 'inputs.json'), 'utf8'))
const env = {...process.env, GITHUB_API_URL: 'http://127.0.0.1:8730/github'}
for (const name of ['OPENAI_API_KEY', 'AI_REVIEWER_LIGHT_MODEL', 'AI_REVIEWER_HEAVY_MODEL', 'NODE_OPTIONS', 'RUN_RECORD']) {
  delete env[name]
}
for (const [name, value] of Object.entries(defaults)) env['INPUT_' + name.toUpperCase()] = value

const checks = [
  ['unknown-event', {GITHUB_EVENT_NAME: 'workflow_dispatch'}, 0, /Unsupported GitHub event: workflow_dispatch/],
  ['uncaught', {GITHUB_EVENT_NAME: 'workflow_dispatch', PROBE_FAILURE: 'uncaught'}, 1, /Uncaught Exception thrown: Error: RC4_SYNTHETIC_UNCAUGHT/],
  ['rejection', {GITHUB_EVENT_NAME: 'workflow_dispatch', PROBE_FAILURE: 'rejection'}, 1, /Unhandled Rejection at Promise: Error: RC4_SYNTHETIC_REJECTION/]
]
if (env.GITHUB_EVENT_NAME === 'pull_request') {
  checks.push(['missing-key', {}, 1, /Check that the OPENAI_API_KEY secret is configured and not empty/])
}
const results = []
for (const [name, overrides, exit, expectedLog] of checks) {
  const child = spawnSync(process.execPath, ['--require', injection, reviewer], {
    env: {...env, ...overrides},
    encoding: 'utf8',
    timeout: 30_000
  })
  assert.ifError(child.error)
  const trace = child.stdout + child.stderr
  writeFileSync(join(output, name + '.trace'), trace)
  assert.equal(child.status, exit, name)
  assert.match(trace, expectedLog)
  assert.doesNotMatch(trace, /openai sendMessage|model usage: total/)
  results.push({name, exit: child.status})
  console.log(name + ' reached expected exit ' + child.status)
}
writeFileSync(join(output, 'result.json'), JSON.stringify(results, null, 2))
