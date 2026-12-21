import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'

const cli = resolve(process.argv[2] ?? 'dist/lint-report/index.js')
const root = mkdtempSync(join(tmpdir(), 'rc4-portable-lint-'))
const sample = join(root, 'project')
const reusableCache = join(root, 'local-tool-cache')
mkdirSync(sample)
mkdirSync(reusableCache)
const parentEnv = {PATH: process.env.PATH, npm_config_ignore_scripts: 'true',
  npm_config_cache: join(root, 'npm-cache')}
function git(...args) {
  return execFileSync('git', ['-C', sample, ...args], {encoding: 'utf8'}).trim()
}
function config(file, contents) {
  writeFileSync(join(sample, file), contents)
}
function command(name, {tools, cache = reusableCache, bin} = {}) {
  const output = join(root, name + '.json')
  const start = performance.now()
  const log = execFileSync(process.execPath, [cli, '--repo-root', sample, '--base-sha', base,
    '--head-sha', head, '--out', output, ...(tools ? ['--tools', tools] : [])], {
    env: {...parentEnv, TMPDIR: cache, ...(bin ? {PATH: bin + ':' + parentEnv.PATH} : {})},
    encoding: 'utf8', timeout: 160_000, maxBuffer: 4 * 1024 ** 2
  })
  const report = JSON.parse(readFileSync(output, 'utf8'))
  console.log(JSON.stringify({name, elapsedMS: Math.round(performance.now() - start), files: report.filesScanned,
    findings: report.results.map(({tool, ruleId, file, line}) => ({tool, ruleId, file, line})),
    summaries: report.toolSummaries}))
  return {report, log, duration: performance.now() - start}
}
function summary(report, tool) {
  return report.toolSummaries.find(item => item.tool === tool)
}
function failingNpm(directory) {
  const bin = join(directory, 'bin')
  mkdirSync(bin, {recursive: true})
  writeFileSync(join(bin, 'npm'), '#!/bin/sh\nprintf "Injected tool install failure.\\n" >&2\nexit 23\n', {mode: 0o700})
  return bin
}

git('init', '-q')
git('config', 'user.name', 'Lint fixture')
git('config', 'user.email', 'lint-fixture@example.invalid')
config('package.json', '{"type":"module"}\n')
config('eslint.config.mjs', "export default [{ files: ['**/*.js'], rules: { 'no-unused-vars': 'error' } }]\n")
config('tsconfig.json', '{"compilerOptions":{"strict":true},"include":["*.ts"]}\n')
git('add', '.')
git('commit', '-qm', 'add trusted lint configs')
const base = git('rev-parse', 'HEAD')
config('price.js', "const unusedCents=5\nexport    function total(x){return x+1}\n")
config('discount.ts', "export const discount: number = 'five'\n")
git('add', '.')
git('commit', '-qm', 'seed unused pricing value and type mismatch')
const head = git('rev-parse', 'HEAD')

try {
  const original = command('configured')
  for (const tool of ['ESLint', 'Biome', 'TypeScript']) {
    assert.ok(original.report.results.some(item => item.tool === tool), 'Expected real ' + tool)
  }
  assert.ok(original.report.results.some(item => item.ruleId === 'TS2322'))
  assert.equal(summary(original.report, 'Prettier'), undefined)
  assert.equal(summary(original.report, 'Semgrep'), undefined)
  const pretty = command('prettier-on', {tools: 'prettier'})
  assert.ok(pretty.report.results.some(item => item.tool === 'Prettier'))
  for (const name of ['eslint.config.mjs', 'tsconfig.json']) renameSync(join(sample, name), join(root, name))
  const missing = command('missing-config')
  assert.match(summary(missing.report, 'ESLint').unavailableReason, /no ESLint config found/)
  assert.match(summary(missing.report, 'TypeScript').unavailableReason, /no tsconfig.json found/)
  assert.ok(missing.report.results.some(item => item.tool === 'Biome'))
  for (const name of ['eslint.config.mjs', 'tsconfig.json']) renameSync(join(root, name), join(sample, name))
  const installRoot = join(root, 'forced-install-failure')
  const refused = command('install-failure', {cache: installRoot, bin: failingNpm(installRoot)})
  assert.equal(refused.report.results.length, 0)
  assert.match(summary(refused.report, 'ESLint').unavailableReason, /install failed.*exit=23/)
  const timeoutRoot = join(root, 'forced-timeout')
  const toolBin = join(timeoutRoot, 'ai-reviewer-lint-tools/npm/eslint/node_modules/.bin')
  mkdirSync(toolBin, {recursive: true})
  writeFileSync(join(toolBin, 'eslint'), '#!/bin/sh\nexec /bin/sleep 40\n', {mode: 0o700})
  const timeout = command('version-timeout', {cache: timeoutRoot, bin: failingNpm(timeoutRoot)})
  assert.match(summary(timeout.report, 'ESLint').unavailableReason, /ESLint --version failed/)
  assert.equal(timeout.report.results.length, 0)
  assert.ok(timeout.duration >= 9500 && timeout.duration < 30_000)
  console.log('Verified real portable lint reports, default selections, missing configs, install failure, and bounded version timeout.')
} finally {
  rmSync(root, {recursive: true, force: true})
}
