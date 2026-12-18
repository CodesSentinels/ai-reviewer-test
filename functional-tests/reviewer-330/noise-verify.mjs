import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {dir, pr} from './shared.mjs'

const log = readFileSync(join(dir, 'action.log'), 'utf8')
assert.equal(readFileSync(join(dir, 'exit'), 'utf8'), '0')
assert.match(log, /Dropped comment for line range 999-999: no overlapping patch/)
assert.match(log, /similar-merge: 5 findings → 4/)
assert.match(log, /noise-control: 4 findings → posting 2, truncated 2 low-priority/)
const repo = process.env.GITHUB_REPOSITORY
const comments = path => JSON.parse(execFileSync('gh', ['api', `repos/${repo}/${path}`], {encoding: 'utf8'}))
const lines = comments(`pulls/${pr.number}/comments`)
const summaries = comments(`issues/${pr.number}/comments`).filter(note => note.body.includes('commit-ids-reviewed-start'))
const reviewed = summaries[0]?.body.split('commit-ids-reviewed-start -->')[1]?.split('commit-ids-reviewed-end')[0]
const critical = lines.filter(note => note.body.includes('[NOISE-CRITICAL]'))
const major = lines.filter(note => note.body.includes('[NOISE-MAJOR]'))
const actual = {head: pr.head.sha, summaryIds: summaries.map(note => note.id),
  findings: lines.map(note => ({id: note.id, path: note.path, line: note.line, body: note.body}))}
writeFileSync(join(dir, 'result.json'), JSON.stringify(actual, null, 2))
assert.equal(summaries.length, 1)
assert.ok(reviewed?.includes(pr.head.sha))
assert.equal(lines.length, 2, 'Only one critical group and one major finding may be delivered')
assert.equal(critical.length, 1)
assert.equal(critical[0].line, 4)
assert.match(critical[0].body, /\[!CAUTION\]/)
assert.match(critical[0].body, /1 处同类问题：L6/)
assert.equal(major.length, 1)
assert.equal(major[0].line, 8)
assert.match(major[0].body, /\[!WARNING\]/)
assert.match(major[0].body, /<summary>🔧 Suggested fix<\/summary>\s+```diff\n-  const rounded = Math.floor\(cents\)\n\+  const rounded = Math.round\(cents\)\n```/)
assert.ok(lines.every(note => note.path === 'probe330/noise.js' && !/NOISE-(?:MINOR|NIT|INVALID)/.test(note.body)))
console.log(`Verified summary ${summaries[0].id}, critical ${critical[0].id} and major ${major[0].id} for ${pr.head.sha}`)
