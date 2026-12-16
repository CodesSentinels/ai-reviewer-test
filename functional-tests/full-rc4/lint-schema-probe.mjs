import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parseLintReport} from './lint/report-schema.js'

const report = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const inputFinding = report.results.find(result => result.tool === 'TypeScript')
assert.ok(inputFinding, 'Expected a finding from the CLI-generated report')
const valid = parseLintReport(report)
assert.equal(valid.ok, true)
assert.equal(valid.dropped, 0)
assert.equal(valid.report.results.length, report.results.length)

const malformedTopLevel = [[], {results: 'invalid'}, {toolSummaries: 'invalid'}]
for (const input of malformedTopLevel) {
  const result = parseLintReport(input)
  assert.equal(result.ok, false)
  assert.equal(result.report, null)
}
console.log('PASS FT-205 malformed report fields are rejected')

const invalidFindingFields = [
  ['FT-206', {file: '/synthetic/receipt.ts'}],
  ['FT-207', {file: '../synthetic-receipt.ts'}],
  ['FT-208', {severity: 'critical'}],
  ['FT-209', {line: 0}],
  ['FT-209', {column: 1.5}]
]
for (const [caseId, invalidFields] of invalidFindingFields) {
  const result = parseLintReport({results: [inputFinding, {...inputFinding, ...invalidFields}]})
  assert.equal(result.ok, true)
  assert.equal(result.dropped, 1)
  assert.equal(result.report.results.length, 1)
  assert.deepEqual(result.report.results[0], valid.report.results.find(finding => finding.tool === 'TypeScript'))
  console.log(`PASS ${caseId} rejected malformed ${Object.keys(invalidFields)[0]}`)
}

const results = Array.from({length: 501}, () => inputFinding)
const excessive = parseLintReport({results})
assert.equal(excessive.ok, true)
assert.equal(excessive.report.results.length, 500)
assert.ok(excessive.warnings.some(warning => warning.includes('501 results exceed limit 500')))
console.log('PASS FT-210 bounded the finding count')
