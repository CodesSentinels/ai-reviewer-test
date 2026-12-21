import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {dir, pr} from './shared.mjs'

const variant = /^test\/330\/core\/quality-(\w+)-1221$/.exec(pr.head.ref)?.[1]
const repository = process.env.GITHUB_REPOSITORY
function github(path) {
  const raw = execFileSync('gh', ['api', 'repos/' + repository + '/' + path], {encoding: 'utf8'})
  return JSON.parse(raw)
}
const logs = readFileSync(join(dir, 'action.log'), 'utf8')
const requests = readFileSync(join(dir, 'model.jsonl'), 'utf8').trim().split('\n').map(JSON.parse)
const notes = github('issues/' + pr.number + '/comments').filter(note => note.body.includes('raw-summary-start'))
const comments = github('pulls/' + pr.number + '/comments')
const modelOutcomes = requests.filter(request => request.kind === 'quality').map(({file, outcome}) => ({file, outcome}))
const result = {variant, head: pr.head.sha, summaries: notes.map(note => ({
  id: note.id,
  marksHeadReviewed: note.body.includes(pr.head.sha)
})), comments: comments.map(comment => ({id: comment.id, path: comment.path, line: comment.line,
  lgtm: comment.body.includes('LGTM'), recovered: comment.body.includes('[RECOVERED]')})), modelOutcomes}
writeFileSync(join(dir, 'result.json'), JSON.stringify(result, null, 2))
console.log(JSON.stringify(result))
assert.equal(readFileSync(join(dir, 'exit'), 'utf8'), '0')
assert.equal(notes.length, 1)
function outcomes(file) {
  return modelOutcomes.filter(entry => entry.file === file).map(entry => entry.outcome)
}
if (variant === 'faults') {
  assert.match(logs, /openai_retries: 1\b/)
  assert.match(logs, /openai_timeout_ms: 1500\b/)
  for (const [file, first] of [['rate-limit', '429'], ['upstream', '503'], ['deadline', 'timeout']]) {
    assert.deepEqual(outcomes(file), [first, 'recovered'])
    assert.equal(result.comments.filter(item => item.path === 'probe330/' + file + '.js' && item.recovered).length, 1)
  }
  for (const [file, outcome] of [['model-format', 'malformed-text'], ['empty', 'empty'], ['json', 'malformed-json']]) {
    assert.ok(outcomes(file).includes(outcome))
    assert.equal(result.comments.filter(item => item.path === 'probe330/' + file + '.js').length, 0)
  }
  assert.ok(result.comments.some(item => item.path === 'probe330/positive.js'))
} else {
  const requiresReview = variant !== 'base'
  const publishesLgtm = variant === 'lgtm'
  assert.match(logs, new RegExp('review_simple_changes: ' + requiresReview))
  assert.match(logs, new RegExp('review_comment_lgtm: ' + publishesLgtm))
  assert.ok(notes[0].body.includes(pr.head.sha))
  if (requiresReview) {
    assert.deepEqual(outcomes('nits'), ['lgtm'])
  } else {
    assert.match(logs, /filename: probe330\/nits.js, triage: APPROVED/)
    assert.deepEqual(outcomes('nits'), [])
  }
  assert.deepEqual(outcomes('greeter'), ['lgtm'])
  if (publishesLgtm) {
    assert.equal(result.comments.length, 2)
    assert.ok(result.comments.every(comment => comment.lgtm))
  } else {
    assert.equal(result.comments.length, 0)
  }
}
console.log('Verified review quality fixture variant ' + variant)
