import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync, readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {attempt, dir, event, isCommand, pr} from './shared.mjs'

const repo = process.env.GITHUB_REPOSITORY
const log = readFileSync(join(dir, 'action.log'), 'utf8')
const modelFile = join(dir, 'model.jsonl')
const model = existsSync(modelFile) ? readFileSync(modelFile, 'utf8').trim().split('\n').map(JSON.parse) : []
const conversation = model.filter(entry => entry.kind === 'conversation')
function comments() {
  return JSON.parse(execFileSync('gh', ['api', 'repos/' + repo + '/pulls/' + pr.number + '/comments?per_page=100'],
    {encoding: 'utf8'}))
}
const commentBody = event.comment?.body ?? ''
const caseName = event.sender?.type === 'Bot' ? 'SELF'
  : /\bCONV_(FIRST|SECOND|HUMAN|LONG|IGNORE|ARCHIVE|RECENT|MISSING_DIFF)\b/.exec(commentBody)?.[1]
const published = comments()
const result = {pr: pr.number, attempt, caseName: caseName ?? (isCommand ? 'other-comment' : 'baseline'),
  trigger: event.comment?.id, modelCalls: model.filter(item => item.kind === 'request').length,
  conversation,
  unavailable: published.find(comment => comment.user.type === 'Bot' && comment.body.includes('未能定位关联的代码 diff'))?.id,
  seed: published.find(comment => comment.body.includes('[CONV-SELF-PROBE]'))?.id,
  replies: published.filter(comment => comment.user.type === 'Bot' && /\[CONV-ANSWER-/.test(comment.body))
    .map(comment => ({id: comment.id, parent: comment.in_reply_to_id, tag: /\[CONV-ANSWER-[A-Z]+\]/.exec(comment.body)?.[0]}))}
writeFileSync(join(dir, 'result.json'), JSON.stringify(result, null, 2))
console.log(JSON.stringify(result))
assert.equal(readFileSync(join(dir, 'exit'), 'utf8'), '0')
if (!isCommand) {
  assert.ok(result.seed, 'Expected a controlled review finding')
} else if (caseName === 'MISSING_DIFF') {
  assert.equal(result.modelCalls, 0)
  assert.equal(event.comment.diff_hunk, '')
  assert.match(readFileSync(join(dir, 'platform.jsonl'), 'utf8'), /probe-unavailable-diff/)
  assert.ok(result.unavailable, 'Expected a diagnostic reply without claiming to read the diff')
} else if (['SELF', 'IGNORE', 'ARCHIVE', 'RECENT'].includes(caseName)) {
  assert.equal(result.modelCalls, 0)
  assert.match(log, /no bot mention|bot comment|comment from bot|ignored.*[Bb]ot/)
  assert.equal(result.replies.filter(reply => reply.tag === '[CONV-ANSWER-' + caseName + ']').length, 0)
} else if (['FIRST', 'SECOND', 'HUMAN', 'LONG'].includes(caseName)) {
  const answers = result.replies.filter(reply => reply.tag === '[CONV-ANSWER-' + caseName + ']')
  if (attempt === 1) {
    assert.equal(conversation.length, 1)
    assert.equal(conversation[0].lineDiff, true)
    assert.equal(answers.length, 1)
    assert.equal(answers[0].parent, event.comment.in_reply_to_id)
  } else {
    assert.equal(answers.length, 1, 'Same event must not publish a second conversation reply')
    assert.equal(result.modelCalls, 0)
  }
}
console.log('Verified conversation fixture ' + result.caseName + ' attempt ' + attempt)
