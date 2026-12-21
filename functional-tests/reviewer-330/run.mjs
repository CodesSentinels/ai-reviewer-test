import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { dir, scenario, attempt, token, usagePath, noConfigCases } from './shared.mjs'

const modelUrl = 'http://127.0.0.1:8730/v1'
const inputs = {
  ...JSON.parse(readFileSync(join(dir, 'inputs.json'), 'utf8')),
  bot_github_login: 'codesentinel-review-bot[bot]',
  debug: 'true',
  review_simple_changes: 'true',
  openai_concurrency_limit: '2',
  github_concurrency_limit: '2',
  initial_pr_summary_only: 'true',
  warn_files: '25',
  max_files: '4',
  review_comment_lgtm: 'false',
  disable_release_notes: 'true',
  max_review_comments: '5',
  enable_web_search: 'false',
  enable_dependency_analysis: 'false',
  enable_shell: String(scenario === 'tools'),
  enable_lint_tools: 'false',
  openai_base_url: modelUrl,
  openai_timeout_ms: '300000',
  openai_retries: '0'
}
const model = role => JSON.stringify({
  provider: scenario === 'router' ? 'deepseek' : 'openai-compatible',
  name: scenario === 'router' ? 'deepseek-chat' : `gh330-${role}`,
  baseUrl: modelUrl,
  apiKeyRef: 'PROBE_MODEL_KEY',
  pricing: { input: 1, output: 2 }
})
const legacy = ['core', 'legacy'].includes(scenario)
const cloud = scenario === 'large'
if (cloud && (!process.env.CLOUD_OSS_PREFIX || !process.env.CLOUD_OSS_BUCKET ||
    !process.env.CLOUD_OSS_REGION || !process.env.CLOUD_OSS_ID || !process.env.CLOUD_OSS_SECRET)) {
  throw new Error('B11 requires the configured cloud OSS prefix, bucket, region and writer')
}
const recording = !noConfigCases.has(scenario) && !['bad-light', 'bad-heavy', 'router', 'usage-failure'].includes(scenario)
const env = {
  ...process.env,
  NODE_OPTIONS: `--require=${resolve('functional-tests/reviewer-330/observe.cjs')}`,
  GITHUB_API_URL: 'http://127.0.0.1:8730/github',
  OPENAI_API_KEY: token,
  PROBE_MODEL_KEY: token,
  AI_REVIEWER_LIGHT_MODEL: legacy ? '' : scenario === 'bad-light' ? '{' : model('light'),
  AI_REVIEWER_HEAVY_MODEL: legacy ? '' : scenario === 'bad-heavy' ? '{' : model('heavy'),
  AI_REVIEWER_USAGE_ENDPOINT: ['tools', 'usage-failure'].includes(scenario) ? `http://127.0.0.1:8730${usagePath}` : '',
  RUN_RECORD: recording ? (scenario === 'metadata' ? 'metadata' : 'full') : '',
  RUN_RECORD_STORE: 'oss',
  RUN_RECORD_SAMPLE_RATE: '1',
  RUN_RECORD_ALLOW_GITHUB_HOSTED: scenario === 'hosted-off' ? '' : 'true',
  RUN_RECORD_OSS_REGION: cloud ? process.env.CLOUD_OSS_REGION : 'cn-shanghai',
  RUN_RECORD_OSS_BUCKET: cloud ? process.env.CLOUD_OSS_BUCKET : 'gh330-fixtures',
  RUN_RECORD_OSS_PREFIX: [cloud ? process.env.CLOUD_OSS_PREFIX : 'fixtures', 'issue-330', process.env.GITHUB_RUN_ID, attempt].join('/'),
  RUN_RECORD_OSS_ENDPOINT: cloud ? '' : 'https://gh330-fixtures.invalid',
  RUN_RECORD_OSS_CNAME: cloud ? '' : 'true',
  OSS_ACCESS_KEY_ID: cloud ? process.env.CLOUD_OSS_ID : 'gh330-fixture',
  OSS_ACCESS_KEY_SECRET: cloud ? process.env.CLOUD_OSS_SECRET : token
}
for (const name of ['CLOUD_OSS_ID', 'CLOUD_OSS_SECRET']) delete env[name]
if (!recording) delete env.RUN_RECORD
for (const [name, value] of Object.entries(inputs)) env[`INPUT_${name.toUpperCase()}`] = value
const result = spawnSync(process.execPath, [join(process.env.REVIEWER, 'dist/index.js')], { env, stdio: 'inherit' })
if (result.error) throw result.error
writeFileSync(join(dir, 'exit'), String(result.status))
const summary = process.env.GITHUB_STEP_SUMMARY
writeFileSync(join(dir, 'summary.md'), existsSync(summary) ? readFileSync(summary) : '')
