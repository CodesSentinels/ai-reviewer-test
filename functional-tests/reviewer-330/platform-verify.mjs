import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync, readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {dir, event, isCommand, pr} from './shared.mjs'

const repo = process.env.GITHUB_REPOSITORY
const variant = /\/platform-(writes|resolve)-1221b$/.exec(pr.head.ref)?.[1]
function api(path) {
  return JSON.parse(execFileSync('gh', ['api', 'repos/' + repo + '/' + path], {encoding: 'utf8'}))
}
const reads = 'pulls/' + pr.number
const comments = api(reads + '/comments')
const notes = api('issues/' + pr.number + '/comments')
const trace = readFileSync(join(dir, 'action.log'), 'utf8')
const trafficFile = join(dir, 'platform.jsonl')
const traffic = existsSync(trafficFile) ? readFileSync(trafficFile, 'utf8').trim().split('\n').map(JSON.parse) : []
const result = {
  variant, isCommand, pr: pr.number, trigger: event.comment?.id,
  inline: comments.map(({id, path, line, in_reply_to_id}) => ({id, path, line, replyTo: in_reply_to_id})),
  summaries: notes.filter(note => note.body.includes('raw-summary-start')).map(note => note.id),
  topLevel: notes.filter(note => note.body.includes('[PLATFORM-FINDING-declined]')).map(note => note.id),
  traffic: traffic.filter(entry => entry.kind.startsWith('probe-'))
}
writeFileSync(join(dir, 'result.json'), JSON.stringify(result, null, 2))
console.log(JSON.stringify(result))
assert.equal(readFileSync(join(dir, 'exit'), 'utf8'), '0')
assert.equal(result.summaries.length, 1)
if (variant === 'writes') {
  const reads = result.traffic.filter(entry => entry.kind === 'probe-file-read')
  assert.deepEqual(reads.slice(0, 2).map(entry => entry.status), [503, 200])
  assert.equal(reads[0].comparison, reads[1].comparison)
  assert.ok(result.traffic.some(entry => entry.kind === 'probe-batch-rejected' && entry.count === 2))
  assert.ok(result.traffic.some(entry => entry.kind === 'probe-inline-rejected'))
  assert.deepEqual(comments.map(({path, line}) => ({path, line})), [{path: 'probe330/accepted.js', line: 2}])
  assert.equal(result.topLevel.length, 1)
  const fallback = notes.find(note => note.id === result.topLevel[0])
  assert.match(fallback.body, /以下 1 条发现无法作为行级评论发布/)
  assert.match(fallback.body, /declined\.js:2/)
  assert.doesNotMatch(fallback.body, /\[PLATFORM-FINDING-accepted\]/)
  assert.match(trace, /posted 1 undeliverable finding\(s\) as a top-level comment/)
} else if (!isCommand) {
  const top = comments.filter(comment => comment.in_reply_to_id == null)
  assert.deepEqual(top.map(comment => comment.path).sort(), ['probe330/accepted.js', 'probe330/declined.js'])
} else {
  assert.deepEqual(result.traffic.filter(entry => entry.kind === 'probe-resolve-refused').map(entry => entry.path), ['probe330/declined.js'])
  assert.deepEqual(result.traffic.filter(entry => entry.kind === 'probe-resolve-forwarded').map(entry => entry.path), ['probe330/accepted.js'])
  const reply = comments.find(comment => comment.user.type === 'Bot' && comment.body.includes('成功解决'))
  assert.ok(reply, 'Expected partial command reply')
  assert.match(reply.body, /共 \*\*2\*\* 条，成功解决 \*\*1\*\* 条，\*\*1\*\* 条失败/)
  assert.match(reply.body, /declined\.js:2/)
  assert.match(reply.body, /权限不足/)
  assert.equal(existsSync(join(dir, 'model.jsonl')), false, 'resolve must not call the model')
  console.log('Verified partial resolution reply ' + reply.id)
}
console.log('Verified platform failure fixture ' + variant + (isCommand ? ' command' : ' automatic review'))
