import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {dir, pr} from './shared.mjs'

const variant = /\/lint-(report|blank)-1221c$/.exec(pr.head.ref)?.[1]
const repo = process.env.GITHUB_REPOSITORY
function github(path) {
  return JSON.parse(execFileSync('gh', ['api', 'repos/' + repo + '/' + path], {encoding: 'utf8'}))
}
const report = JSON.parse(readFileSync(join(process.env.RUNNER_TEMP, 'lint-artifact/report.json'), 'utf8'))
const log = readFileSync(join(dir, 'action.log'), 'utf8')
const comments = github('pulls/' + pr.number + '/comments')
const notes = github('issues/' + pr.number + '/comments').filter(note => note.body.includes('raw-summary-start'))
const fixture = JSON.parse(readFileSync(join(dir, 'inputs.json'), 'utf8'))
const model = readFileSync(join(dir, 'model.jsonl'), 'utf8').trim().split('\n').map(JSON.parse)
const reports = model.filter(item => item.kind === 'report-context').map(({rule, failure}) => ({rule, failure}))
const submittedStats = report.toolSummaries[0]
const summaryRow = notes[0]?.body.split('\n').find(row => row.includes('| ESLint 9.39.1 |'))
const result = {
  submittedStats: {filesScanned: submittedStats.filesScanned, errorsOnChanges: submittedStats.errorsOnChanges,
    warningsOnChanges: submittedStats.warningsOnChanges, durationMS: submittedStats.durationMs},
  summaryRow,
  variant, commit: pr.head.sha, reportVersion: report.toolSummaries[0]?.toolVersion,
  lines: report.results.map(({line}) => line), inputHasPath: Boolean(fixture.lint_report_path),
  comments: comments.map(comment => ({
    id: comment.id, path: comment.path, line: comment.line,
    first: comment.body.includes('[LINT-FIRST]'), second: comment.body.includes('[LINT-SECOND]'),
    attributed: comment.body.includes('ESLint') && comment.body.includes('no-unused-vars')
  })), summary: notes.map(note => note.id), reports
}
writeFileSync(join(dir, 'result.json'), JSON.stringify(result, null, 2))
console.log(JSON.stringify(result))
assert.equal(readFileSync(join(dir, 'exit'), 'utf8'), '0')
assert.equal(notes.length, 1)
assert.ok(notes[0].body.includes(pr.head.sha))
assert.deepEqual(result.lines, [3])
assert.equal(result.reportVersion, '9.39.1')
assert.equal(result.inputHasPath, variant === 'report')
assert.equal(submittedStats.filesScanned, 1)
assert.equal(submittedStats.errorsOnChanges, 1)
assert.equal(submittedStats.warningsOnChanges, 0)
assert.ok(Number.isInteger(submittedStats.durationMs) && submittedStats.durationMs > 0)
assert.ok(summaryRow, 'Expected a visible tool statistics row')
if (variant === 'report') {
  assert.deepEqual(reports.map(entry => entry.rule), [true])
  assert.match(log, /loaded external lint report|lint report loaded/i)
  assert.match(log, /\[review-dedup\].*report\.js: merged 1 duplicate/)
  assert.deepEqual(result.comments.map(({path, line, first, second, attributed}) => ({path, line, first, second, attributed})),
    [{path: 'probe330/report.js', line: 3, first: true, second: true, attributed: true}])
  assert.match(notes[0].body, /ESLint/)
} else {
  assert.match(log, /lint tools disabled by config, skipping/)
  assert.deepEqual(reports.map(entry => entry.rule), [false])
  assert.equal(result.comments.length, 2)
  assert.ok(result.comments.every(comment => !comment.attributed))
}
console.log('Verified lint report fixture ' + variant)
