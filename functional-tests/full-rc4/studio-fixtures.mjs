import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const [evalsDirectory, fixtureDirectory] = process.argv.slice(2)
assert.ok(evalsDirectory && fixtureDirectory, 'Usage: node studio-fixtures.mjs EVALS_CHECKOUT EMPTY_FIXTURE_DIRECTORY')
const evals = resolve(evalsDirectory)
const fixture = resolve(fixtureDirectory)
const data = join(fixture, '.mastra-data')
mkdirSync(data, {mode: 0o700})
const dbUrl = `file:${join(data, 'evals.db')}`
const runEval = (script, args = [], database = dbUrl) => execFileSync(process.execPath, [join(evals, 'src/cli', script), ...args], {
  cwd: evals,
  env: {PATH: process.env.PATH, EVALS_DB_URL: database},
  encoding: 'utf8'
})

const replayDir = join(data, 'replays')
const replayDbUrl = `file:${join(data, 'replay.db')}`
console.log(runEval('replay.ts', ['--dataset', 'fixtures/mock', '--impl', 'stub', '--out', replayDir], replayDbUrl).trim())
assert.equal(readdirSync(replayDir, {withFileTypes: true}).filter(entry => entry.isDirectory()).length, 1)
const comparisonLog = runEval('spike-m1-2a.ts')
console.log(comparisonLog.trim())
const experimentIds = [...comparisonLog.matchAll(/^实验 ([a-f0-9-]{36})/gm)].map(match => match[1])
assert.equal(experimentIds.length, 2)
const {createEvalsMastra} = await import(pathToFileURL(join(evals, 'src/mastra/create.ts')).href)
const mastra = createEvalsMastra({dbUrl})
const comparison = await mastra.datasets.compareExperiments({experimentIds, baselineId: experimentIds[0]})
assert.equal(comparison.items.length, 8)
const pairedReport = join(data, 'paired-fixture')
mkdirSync(pairedReport)
writeFileSync(join(pairedReport, 'compare.json'), JSON.stringify(comparison, null, 2))
writeFileSync(join(pairedReport, 'compare.md'), '# 配对对比测试夹具\n\n由 Mastra 实验配对接口生成的测试数据，共 8 个样本。\n')

const inputs = join(evals, 'fixtures/mock')
for (const stem of ['seeded-paginate-off-by-one', 'pr334-format-price-signature']) {
  for (const tier of ['full', 'metadata']) {
    const original = join(inputs, 'run-records', `${stem}.baseline.${tier}.json`)
    const record = JSON.parse(readFileSync(original, 'utf8'))
    const {platform, repo} = record.snapshotRef
    const directory = join(data, 'private/oss-records', tier, platform, repo.toLowerCase(), record.startedAt.slice(0, 10))
    mkdirSync(directory, {recursive: true})
    record.runId = `${record.snapshotId}.${tier}`
    writeFileSync(join(directory, `${record.runId}.run-record.json`), JSON.stringify(record, null, 2))
    if (tier === 'full') {
      copyFileSync(join(inputs, 'snapshots', `${record.snapshotId}.json`), join(directory, `${record.snapshotId}.snapshot.json`))
    }
  }
}
console.log(`Studio fixture: ${fixture}`)
