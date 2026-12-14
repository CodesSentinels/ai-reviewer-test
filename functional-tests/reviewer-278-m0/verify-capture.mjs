import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const [root, scenario, event, version] = process.argv.slice(2)
const list = directory => existsSync(directory)
  ? readdirSync(directory, { withFileTypes: true, recursive: true }).filter(entry => entry.isFile())
  : []
const entries = list(root)
const expectNone = event === 'reopened' || ['reconcile', 'oss-failure', 'rate-zero', 'hosted-off'].includes(scenario)

if (expectNone) {
  assert.equal(entries.length, 0, 'Unexpected OSS RunRecord or snapshot')
  console.log('Verified there were no successful RunRecord or snapshot uploads')
} else {
  const metadata = scenario === 'dispatch'
  assert.equal(entries.length, metadata ? 1 : 2)
  const records = entries.filter(entry => entry.name.endsWith('.run-record.json'))
  assert.equal(records.length, 1)
  const source = join(records[0].parentPath, records[0].name)
  const raw = readFileSync(source, 'utf8')
  const record = JSON.parse(raw)
  assert.equal(record.snapshotRef.platform, 'github')
  assert.equal(record.versions.reviewer, version.slice(0, 12))
  assert.equal(record.tier, metadata ? 'metadata' : 'full')
  assert.ok(record.ops.tokens.inputTokens > 0)
  assert.ok(record.ops.tokens.outputTokens > 0)
  const { inputTokens, cachedInputTokens, outputTokens } = record.ops.tokens
  const expectedCost = (inputTokens - cachedInputTokens + cachedInputTokens * 0.25 + outputTokens * 2) / 1_000_000
  assert.ok(Math.abs(record.ops.costUsd - expectedCost) < 1e-8, 'Cost must use cached and regular test prices')
  assert.ok(record.writes.length > 0)
  for (const finding of record.findings) {
    assert.equal(finding.sha, record.snapshotRef.headSha)
    assert.ok(finding.path && finding.startLine > 0 && finding.endLine >= finding.startLine)
  }
  assert.ok(!raw.includes('m0-regression-fixture-only-20261214-067db2'))
  if (metadata) {
    assert.equal(record.versions.models.heavy.requested, 'deepseek-chat')
    assert.ok(!raw.includes('reviewer-278-m0-dispatch-source-probe-v1'))
    assert.ok(!raw.includes('idempotencyKey'))
    assert.ok(!record.files.flatMap(file => file.modelCalls).some(call => 'chatResult' in call))
    assert.ok(!record.writes.some(write => 'args' in write || 'result' in write))
  } else {
    assert.equal(Boolean(record.snapshotRef.incrementalBaseSha), event === 'synchronize')
    const snapshot = readFileSync(join(records[0].parentPath, `${record.snapshotId}.snapshot.json`), 'utf8')
    assert.ok(snapshot.includes('ReservationBook'), 'Expected the inventory source in the full snapshot')
    assert.ok(!snapshot.includes('m0-regression-fixture-only-20261214-067db2'))
    assert.ok(record.files.flatMap(file => file.modelCalls).some(call => 'chatResult' in call))
  }
  console.log(JSON.stringify({ tier: record.tier, model: record.versions.models.heavy.requested, tokens: record.ops.tokens, testCostUsd: record.ops.costUsd, findings: record.findings.length, writes: record.writes.length }))
}
