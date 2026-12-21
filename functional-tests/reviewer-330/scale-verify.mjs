import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync, readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {attempt, dir, pr} from './shared.mjs'

const variant = /\/scale-(small|medium|cut|large|cap)-1221$/.exec(pr.head.ref)?.[1]
const log = readFileSync(join(dir, 'action.log'), 'utf8')
const read = name => {
  const file = join(dir, name)
  return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').map(JSON.parse) : []
}
const git = path => JSON.parse(execFileSync('gh', ['api', 'repos/' + process.env.GITHUB_REPOSITORY + '/' + path], {encoding: 'utf8'}))
const metadata = git('pulls/' + pr.number)
const inline = git('pulls/' + pr.number + '/comments?per_page=100')
const notes = git('issues/' + pr.number + '/comments').filter(note => note.body.includes('raw-summary-start'))
const model = read('model.jsonl').filter(item => item.kind === 'scale-response')
const traffic = read('platform.jsonl').filter(item => item.kind === 'scale-platform')
const stages = Object.fromEntries(['light', 'heavy'].map(role => [role, model.filter(item => item.role === role).length]))
const matches = expression => expression.test(log)
const record = {
  variant, attempt, head: pr.head.sha, pr: pr.number, changedFiles: metadata.changed_files,
  modelCalls: model.length, stages, modelPeak: Math.max(0, ...model.map(item => item.active)),
  summaries: [...log.matchAll(/^summarize: (probe330\/[^\s]+)$/gm)].map(item => item[1]).sort(),
  reviewPaths: [...new Set(model.flatMap(item => item.file ? [item.file] : []))].sort(),
  platformCalls: traffic.length,
  routeCounts: Object.fromEntries([...new Set(traffic.map(item => item.operation))].map(kind =>
    [kind, traffic.filter(item => item.operation === kind).length])),
  contentPeak: Math.max(0, ...traffic.filter(item => item.operation === 'contents').map(item => item.active)),
  summary: notes[0]?.id,
  inline: inline.map(({id, path, line}) => ({id, path, line})),
  visibleWarning: (notes[0]?.body ?? '').includes('超过 \x60warn_files\x60'),
  visibleSkipped: (notes[0]?.body ?? '').includes('因超出 max_files 限制未处理'),
  initial: matches(/initial PR detected/),
  incremental: matches(/Will review from commit:/),
  cut: matches(/12 files exceed the limit of 4/)
}
console.log(JSON.stringify(record))
writeFileSync(join(dir, 'result.json'), JSON.stringify(record))
assert.equal(readFileSync(join(dir, 'exit'), 'utf8'), '0')
assert.equal(notes.length, 1)
assert.ok(notes[0].body.includes(pr.head.sha))
if (attempt > 1) {
  assert.equal(model.length, 0)
  assert.match(log, /already reviewed/)
} else if (variant === 'cap') {
  assert.equal(record.changedFiles, 305)
  assert.match(log, /compare returned 300 files \(API limit 300\)/)
  if (record.incremental) {
    assert.deepEqual(record.reviewPaths, ['z-unlisted'])
    assert.deepEqual(record.summaries, ['probe330/z-unlisted.js'])
    assert.equal(record.inline.length, 1)
    assert.equal(record.inline[0].path, 'probe330/z-unlisted.js')
  } else {
    assert.equal(record.initial, true)
    assert.equal(record.inline.length, 0)
    assert.equal(record.summaries.length, 4)
    assert.equal(record.visibleSkipped, true)
  }
} else if (variant === 'small') {
  assert.equal(record.changedFiles, 1)
  assert.deepEqual(record.reviewPaths, ['speed-main'])
  assert.equal(record.inline.length, 1)
  assert.equal(record.visibleWarning, false)
} else if (variant === 'medium') {
  assert.equal(record.changedFiles, 12)
  assert.equal(record.visibleWarning, true)
  assert.equal(record.modelPeak, 2)
  assert.equal(record.contentPeak, 2)
  assert.equal(record.summaries.length, 12)
  assert.ok(record.platformCalls > 15)
} else if (variant === 'cut') {
  assert.equal(record.changedFiles, 12)
  assert.equal(record.cut, true)
  assert.deepEqual(record.summaries, ['probe330/speed-01.js', 'probe330/speed-02.js', 'probe330/speed-03.js', 'probe330/speed-04.js'])
} else if (!record.incremental) {
  assert.equal(record.changedFiles, 81)
  assert.equal(record.initial, true)
  assert.equal(record.summaries.length, 81)
  assert.equal(record.modelPeak, 2)
  assert.equal(record.visibleWarning, true)
  assert.equal(record.inline.length, 0)
  assert.deepEqual(record.reviewPaths, [])
  assert.match(notes[0].body, /新增 80 \/ 81/)
  assert.ok(record.summaries.includes('probe330/large-module.ts'))
} else {
  assert.equal(record.initial, false)
  assert.deepEqual(record.reviewPaths, ['speed-main'])
  assert.equal(record.inline.length, 1)
  assert.deepEqual(record.summaries, ['probe330/speed-main.js'])
}
console.log('Verified scale fixture ' + variant + ' attempt ' + attempt)
