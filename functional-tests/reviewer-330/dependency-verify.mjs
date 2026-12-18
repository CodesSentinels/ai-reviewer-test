import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {dir, pr} from './shared.mjs'

const mode = 'base'
const repo = process.env.GITHUB_REPOSITORY
const data = path => JSON.parse(execFileSync('gh', ['api', `repos/${repo}/${path}`], {encoding: 'utf8'}))
const log = readFileSync(join(dir, 'action.log'), 'utf8')
assert.equal(readFileSync(join(dir, 'exit'), 'utf8'), '0')
assert.match(log, new RegExp(`enable_dependency_analysis: ${mode !== 'off'}`))
if (mode === 'off') {
  assert.doesNotMatch(log, /starting cross-file dependency analysis|fetching repo tree/)
} else if (mode === 'one') {
  assert.match(log, /max_dependency_files: 1\b/)
  assert.match(log, /limiting candidate files from \d+ to 1/)
  assert.match(log, /fetched 1 external file contents/)
} else {
  assert.match(log, /aa-direct\.js → 1 references found/)
  assert.match(log, /alias\.js → 1 references found/)
  assert.match(log, /directory-caller\.ts → 1 references found/)
}
assert.match(log, /Dropped comment for line range 20-20/)
assert.match(log, /Dropped comment for line range 999-999/)
const comments = data(`pulls/${pr.number}/comments`)
const notes = data(`issues/${pr.number}/comments`).filter(note => note.body.includes('commit-ids-reviewed-start'))
assert.equal(notes.length, 1)
assert.ok(notes[0].body.includes(pr.head.sha))
assert.deepEqual(comments.map(({path, line}) => ({path, line})), [{path: 'probe330/dependency.js', line: 3}])
assert.match(comments[0].body, /\[DEP-VALID\]/)
writeFileSync(join(dir, 'result.json'), JSON.stringify({mode, summary: notes[0].id, inline: comments[0].id, sha: pr.head.sha}))
console.log(`Verified dependency mode ${mode}, summary ${notes[0].id}, line comment ${comments[0].id}, and both discarded lines`)
