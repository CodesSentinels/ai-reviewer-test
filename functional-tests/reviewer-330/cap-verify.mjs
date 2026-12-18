import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {attempt, dir, pr} from './shared.mjs'

const repo = process.env.GITHUB_REPOSITORY
const data = path => JSON.parse(execFileSync('gh', ['api', `repos/${repo}/${path}`], {encoding: 'utf8'}))
const log = readFileSync(join(dir, 'action.log'), 'utf8')
assert.equal(readFileSync(join(dir, 'exit'), 'utf8'), '0')
assert.match(log, /max_review_comments: 5/)
const comments = data(`pulls/${pr.number}/comments`)
const summary = data(`issues/${pr.number}/comments`).filter(note => note.body.includes('commit-ids-reviewed-start'))
const ranked = comments.map(comment => ({
  id: comment.id, line: comment.line,
  candidate: Number(comment.body.match(/\[CAP-(\d+)\]/)?.[1]),
  badge: comment.body.match(/\[!(CAUTION|WARNING)\]/)?.[1]
})).sort((left, right) => left.candidate - right.candidate)
const review = data(`pulls/${pr.number}/reviews`).filter(item => item.body?.includes('truncated 25 lower-priority'))
writeFileSync(join(dir, 'result.json'), JSON.stringify({attempt, head: pr.head.sha, summary: summary[0]?.id,
  review: review[0]?.id, ranked}, null, 2))
assert.equal(summary.length, 1)
assert.ok(summary[0].body.includes(pr.head.sha))
assert.deepEqual(ranked.map(item => item.candidate), [26, 27, 28, 29, 30])
assert.deepEqual(ranked.map(item => item.badge), ['WARNING', 'WARNING', 'CAUTION', 'CAUTION', 'CAUTION'])
assert.ok(ranked.every(item => item.line === item.candidate + 1))
assert.equal(review.length, 1)
assert.match(review[0].body, /Posted \(after noise control\): 5 — truncated 25 lower-priority/)
if (attempt === 1) assert.match(log, /noise-control: 30 findings → posting 5, truncated 25 low-priority/)
else assert.match(log, /already reviewed/)
console.log(`Verified the 30-to-5 configuration with summary ${summary[0].id}, review ${review[0].id}, and attempt ${attempt}`)
