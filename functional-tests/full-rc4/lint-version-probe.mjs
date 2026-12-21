import assert from 'node:assert/strict'
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {runLintTools} from './lint/index.js'
import {GitHubConfigProvider} from './platform/github-config-provider.js'

const version = '9.39.1'
const defaultInputs = JSON.parse(readFileSync(process.argv[2], 'utf8'))
for (const [name, value] of Object.entries(defaultInputs)) {
  process.env['INPUT_' + name.toUpperCase()] = value
}
process.env.INPUT_ENABLE_LINT_TOOLS = 'true'
process.env.INPUT_ENABLE_ESLINT = 'true'
process.env.INPUT_ENABLE_BIOME = 'false'
process.env.INPUT_ENABLE_TSC = 'false'
process.env.INPUT_ENABLE_PRETTIER = 'false'
process.env.INPUT_ENABLE_SEMGREP = 'false'
process.env.INPUT_ESLINT_VERSION = version
const options = new GitHubConfigProvider().getOptions()
assert.equal(options.enableLintTools, true)
assert.equal(options.toolVersionOverrides.eslint, version)

const workspace = mkdtempSync(join(tmpdir(), 'configured-tool-version-'))
try {
  const source = 'const unusedAmount = 25\nexport const precision = 2\n'
  writeFileSync(join(workspace, 'fixture.mjs'), source)
  writeFileSync(join(workspace, 'eslint.config.mjs'),
    "export default [{files: ['**/*.mjs'], rules: {'no-unused-vars': 'error'}}]\n")
  const diff = '@@ -0,0 +1,2 @@\n+' + source.trimEnd().replaceAll('\n', '\n+') + '\n'
  const lint = await runLintTools({
    repoRoot: workspace, filesAndChanges: [['fixture.mjs', source, diff]],
    toolEnableOverrides: options.toolEnableOverrides,
    toolVersionOverrides: options.toolVersionOverrides
  })
  assert.deepEqual(lint.toolSummaries.map(({tool, available, toolVersion}) => ({tool, available, toolVersion})),
    [{tool: 'ESLint', available: true, toolVersion: version}])
  assert.ok(lint.results.some(result => result.toolVersion === version && result.ruleId === 'no-unused-vars' &&
    result.file === 'fixture.mjs' && result.line === 1))
  console.log('Verified the Action ESLint version override ' + version + ' with a real install and line-1 finding.')
} finally {
  rmSync(workspace, {recursive: true, force: true})
}
