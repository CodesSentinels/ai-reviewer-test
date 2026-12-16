import assert from 'node:assert/strict'
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {runLintTools} from './lint/index.js'

const root = mkdtempSync(join(tmpdir(), 'reviewer-semgrep-'))
try {
  const file = 'receipt.js'
  const source = 'console.log("rc4-synthetic")\n'
  const matchingRules = join(root, 'matching.yml')
  const otherRules = join(root, 'other.yml')
  const writeRule = (path, literal) => {
    writeFileSync(path, `rules:
  - id: rc4-fixture
    pattern: console.log("${literal}")
    message: Controlled Semgrep fixture
    languages: [javascript]
    severity: WARNING
`)
  }
  writeFileSync(join(root, file), source)
  writeRule(matchingRules, 'rc4-synthetic')
  writeRule(otherRules, 'different-literal')

  const options = {
    repoRoot: root,
    filesAndChanges: [[file, '', `@@ -0,0 +1,1 @@\n+${source}`, []]],
    toolEnableOverrides: {eslint: false, biome: false, tsc: false, prettier: false},
    semgrepConfig: matchingRules
  }
  const disabled = await runLintTools(options)
  assert.equal(disabled.toolSummaries.length, 0)
  assert.equal(disabled.results.length, 0)

  const enabledOptions = {
    ...options,
    toolEnableOverrides: {...options.toolEnableOverrides, semgrep: true}
  }
  const matching = await runLintTools(enabledOptions)
  assert.ok(matching.results.some(finding =>
    finding.tool === 'Semgrep' && finding.file === file && finding.line === 1 &&
    finding.ruleId.endsWith('rc4-fixture')
  ))

  const other = await runLintTools({...enabledOptions, semgrepConfig: otherRules})
  assert.equal(other.toolSummaries.length, 1)
  assert.equal(other.results.length, 0)
  console.log(JSON.stringify({disabled, matching, other}, null, 2))
} finally {
  rmSync(root, {recursive: true, force: true})
}
