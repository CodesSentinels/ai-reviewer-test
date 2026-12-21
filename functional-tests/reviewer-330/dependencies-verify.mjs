import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {dir, pr} from './shared.mjs'

const mode = 'contracts'
const log = readFileSync(join(dir, 'action.log'), 'utf8')
const model = readFileSync(join(dir, 'model.jsonl'), 'utf8').trim().split('\n').map(JSON.parse)
const observed = model.filter(item => item.kind === 'dependency-contract')
const api = url => JSON.parse(execFileSync('gh', ['api', 'repos/' + process.env.GITHUB_REPOSITORY + '/' + url], {encoding: 'utf8'}))
const notes = api('issues/' + pr.number + '/comments?per_page=100').filter(note => note.body.includes('raw-summary-start'))
const inline = api('pulls/' + pr.number + '/comments?per_page=100').map(note => ({
  id: note.id, path: note.path, line: note.line, marker: /\[XDEP-[A-Z-]+\]/.exec(note.body)?.[0]
}))
const treeLines = log.split('\n').filter(line => line.includes('fetching repo tree for:'))
const record = {
  mode, head: pr.head.sha, tree: treeLines.map(line => line.trim()),
  summary: notes.map(note => note.id), inline, observed,
  analysis: /starting cross-file dependency analysis/.test(log)
}
console.log(JSON.stringify(record))
writeFileSync(join(dir, 'result.json'), JSON.stringify(record))
assert.equal(readFileSync(join(dir, 'exit'), 'utf8'), '0')
assert.equal(record.analysis, true)
assert.equal(notes.length, 1)
assert.ok(notes[0].body.includes(pr.head.sha))
assert.ok(treeLines.some(line => line.includes(pr.head.sha)))
if (mode === 'contracts') {
  const byFile = new Map(observed.map(item => [item.file, item]))
  assert.equal(byFile.get('changed-signature')?.ownCaller, true)
  assert.equal(byFile.get('changed-return')?.ownCaller, true)
  assert.equal(byFile.get('changed-signature')?.previous, true)
  assert.equal(byFile.get('changed-return')?.previous, true)
  assert.equal(byFile.get('changed-signature')?.updated, true)
  assert.equal(byFile.get('changed-return')?.updated, true)
  assert.ok(observed.every(item => !item.otherModeCaller))
  assert.ok(inline.some(note => note.marker === '[XDEP-SIGNATURE]' && note.line === 1))
  assert.ok(inline.some(note => note.marker === '[XDEP-RETURN]' && note.line === 2))
} else {
  assert.ok(observed.some(item => item.file === 'optional-module' && item.ownCaller && item.updated))
  assert.ok(observed.every(item => !item.otherModeCaller))
  assert.ok(inline.some(note => note.marker === '[XDEP-OPTIONAL]' && note.line === 2))
}
console.log('Verified dependency context for ' + mode)
