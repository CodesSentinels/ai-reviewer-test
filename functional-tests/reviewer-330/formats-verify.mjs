import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync, readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {dir, event, isCommand, pr, token} from './shared.mjs'

const api = path => JSON.parse(execFileSync('gh', ['api', 'repos/' + process.env.GITHUB_REPOSITORY + '/' + path],
  {encoding: 'utf8'}))
const log = readFileSync(join(dir, 'action.log'), 'utf8')
const modelOutput = join(dir, 'model.jsonl')
const model = existsSync(modelOutput) ? readFileSync(modelOutput, 'utf8').trim().split('\n').map(JSON.parse) : []
const inline = api('pulls/' + pr.number + '/comments?per_page=100')
const notes = api('issues/' + pr.number + '/comments?per_page=100')
const reviewerToken = process.env.REVIEWER_LOG_TOKEN
assert.ok(reviewerToken && reviewerToken.length >= 20, 'Reviewer token is available only for in-runner comparison')
const record = {
  pr: pr.number, action: event.action, mode: isCommand ? 'ack-off' : 'formats',
  exit: Number(readFileSync(join(dir, 'exit'), 'utf8')),
  tokenExposed: log.includes(reviewerToken),
  modelKeyExposed: log.includes(token),
  modelFormats: [...new Set(model.filter(call => call.kind === 'format-case').map(call => call.format))].sort()
}
if (isCommand) {
  const id = event.comment.id
  const reactions = api('pulls/comments/' + id + '/reactions?per_page=100')
  const replies = inline.filter(note => note.in_reply_to_id === id && note.user.type === 'Bot')
  record.trigger = id
  record.reactions = reactions.map(reaction => reaction.content)
  record.replies = replies.map(reply => reply.id)
  record.executed = /dispatcher outcome: .*"command":"help".*"ok":true/.test(log)
  record.helpReply = replies.some(reply => reply.body.includes('cmd-reply:' + id + ':help'))
  record.disabledConfig = /command_ack_reaction:\s*none/i.test(log)
  record.ackAttempted = /ack reaction .* added|early ack reaction sent|addAckReaction failed/.test(log)
} else {
  record.summary = notes.filter(note => note.body.includes('raw-summary-start')).map(note => note.id)
  record.inline = inline.map(note => ({
    id: note.id, path: note.path, line: note.line, body: /\[FMT-(?:LINE|FENCED-LINE|JSON|FENCED-JSON)\]/.exec(note.body)?.[0],
    leakedFence: note.body.includes(String.fromCharCode(96).repeat(3))
  }))
}
console.log(JSON.stringify(record))
writeFileSync(join(dir, 'result.json'), JSON.stringify(record))
assert.equal(record.exit, 0)
assert.equal(record.tokenExposed, false)
assert.equal(record.modelKeyExposed, false)
if (isCommand) {
  assert.equal(record.executed, true)
  assert.equal(record.helpReply, true)
  assert.deepEqual(record.reactions, [])
  assert.equal(record.replies.length, 1)
  // An early-ACK status line can be unconditional. The API count and observed configuration establish behavior.
  assert.equal(record.disabledConfig, true)
} else {
  assert.deepEqual(record.modelFormats, ['fenced-json', 'fenced-line', 'json', 'line'])
  assert.equal(record.summary.length, 1)
  assert.ok(record.inline.some(note => note.line === 2 && note.body === '[FMT-LINE]'))
  assert.ok(record.inline.some(note => note.line === 2 && note.body === '[FMT-FENCED-LINE]' && !note.leakedFence))
}
console.log('Verified review format and disabled ACK probe')
