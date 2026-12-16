import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'

const bundle = resolve(process.argv[2] ?? 'dist/gitlab-trigger/index.js')
const scratch = mkdtempSync(join(tmpdir(), 'gitlab-payload-probe-'))
const payloadPath = join(scratch, 'event.json')
const project = {id: 77, path_with_namespace: 'fixture/demo'}
const lastCommit = {id: 'a'.repeat(40)}
const mr = {
  object_kind: 'merge_request',
  project,
  user: {username: 'fixture-author'},
  object_attributes: {
    action: 'open', iid: 42, source_project_id: 77, target_project_id: 77,
    last_commit: lastCommit
  }
}
const note = {
  object_kind: 'note',
  project,
  user: {username: 'fixture-author'},
  merge_request: {iid: 42, last_commit: lastCommit},
  object_attributes: {
    id: 101, action: 'create', noteable_type: 'MergeRequest', note: '@ai-reviewer help'
  }
}
const inputCases = [
  ['FT-266', {...note, merge_request: undefined, object_attributes: {...note.object_attributes, noteable_type: 'Issue'}}, 0, /noteable_type 'Issue' is not MergeRequest/],
  ['FT-267', {...note, object_attributes: {...note.object_attributes, system: true}}, 0, /system note.*ignorable/],
  ['FT-268', {...note, object_attributes: {...note.object_attributes, action: 'update'}}, 0, /not 'create'.*ignorable/],
  ['FT-269', {...mr, project: {path_with_namespace: 'fixture/demo'}}, 1, /missing project\.id/],
  ['FT-270', {...mr, object_attributes: {...mr.object_attributes, iid: undefined}}, 1, /missing object_attributes\.iid/],
  ['FT-271', {...mr, object_attributes: {...mr.object_attributes, last_commit: undefined}}, 1, /missing or invalid object_attributes\.last_commit\.id/],
  ['FT-272', {object_kind: 'fixture_unknown'}, 0, /(?:unknown_event|unsupported.*object_kind)/i],
  ['FT-273', {...mr, object_attributes: {...mr.object_attributes, source_project_id: 78}}, 1, /fork MR not supported/]
]

try {
  for (const [caseId, payload, expectedStatus, diagnostic] of inputCases) {
    writeFileSync(payloadPath, JSON.stringify(payload))
    // Keep the bundle's validation path isolated from real GitLab credentials.
    const execution = spawnSync(process.execPath, [bundle], {
      env: {PATH: process.env.PATH, CI_SERVER_URL: 'https://gitlab.invalid',
        GITLAB_PAT: 'synthetic-test-placeholder', TRIGGER_PAYLOAD: payloadPath},
      encoding: 'utf8', timeout: 10_000
    })
    if (execution.error) throw execution.error
    const output = `${execution.stdout}\n${execution.stderr}`
    assert.equal(execution.status, expectedStatus, `${caseId}: ${output}`)
    assert.match(output, diagnostic, caseId)
    console.log(`PASS ${caseId} (exit ${execution.status})`)
  }
} finally {
  rmSync(scratch, {recursive: true, force: true})
}
