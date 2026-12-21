import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {dir, pr} from './shared.mjs'
import {markers} from './diagnostic-canaries.mjs'

const variant = /\/diagnostics-(on|off)-1221c$/.exec(pr.head.ref)?.[1]
const debug = variant === 'on'
const language = debug ? 'zh-CN' : 'en-US'
const repo = process.env.GITHUB_REPOSITORY
const log = readFileSync(join(dir, 'action.log'), 'utf8')
const service = readFileSync(join(dir, 'model.jsonl'), 'utf8').trim().split('\n').map(JSON.parse)
const calls = service.filter(item => item.kind === 'diagnostic-model').map(item => ({lang: item.lang}))
const data = path => JSON.parse(execFileSync('gh', ['api', 'repos/' + repo + '/' + path], {encoding: 'utf8'}))
const notes = data('issues/' + pr.number + '/comments')
const summary = notes.find(note => note.body.includes('raw-summary-start'))
const comments = data('pulls/' + pr.number + '/comments')
const description = data('pulls/' + pr.number).body
const results = {
  variant, pr: pr.number, head: pr.head.sha, language,
  exposed: Object.fromEntries(Object.entries(markers).map(([name, value]) => [name, log.includes(value)])),
  modelFailure: log.includes('RC4_MODEL_DIAGNOSTIC'),
  platformFailure: log.includes('RC4_PLATFORM_DIAGNOSTIC'),
  headerMasked: /Authorization:\s*Bearer\s*\*{3}/i.test(log),
  queryMasked: /[?&]api_key=\*{3}(?:&|[^\w]|$)/.test(log),
  safeRequestId: log.includes('fixture-public-id'),
  loggedLanguage: log.includes('language: ' + language),
  modes: [...new Set(calls.map(item => item.lang))],
  releaseNotesLocalized: typeof description === 'string' && description.includes('本次变更更新了定价规则。') &&
    description.includes('release-notes') && description.includes('Checks GitHub workflow permissions'),
  summary: summary?.id, inline: comments.map(item => ({id: item.id, path: item.path, author: item.user.login}))
}
writeFileSync(join(dir, 'result.json'), JSON.stringify(results, null, 2))
console.log(JSON.stringify(results))
assert.equal(readFileSync(join(dir, 'exit'), 'utf8'), '0')
assert.match(log, new RegExp('debug: ' + debug))
assert.equal(Object.values(results.exposed).some(Boolean), false, 'Raw synthetic secret found in the reviewer subprocess log')
assert.equal(results.modelFailure, true)
assert.equal(results.platformFailure, true)
assert.equal(results.headerMasked, true)
assert.equal(results.queryMasked, true)
assert.equal(results.safeRequestId, true)
assert.deepEqual(results.modes, [language])
assert.equal(results.loggedLanguage, true)
assert.ok(summary)
assert.equal(results.releaseNotesLocalized, true, 'Expected a localized release note and the original PR description')
assert.match(summary.body, debug ? /本次变更更新了定价规则/ : /This change updates the pricing rule/)
assert.equal(comments.length, 1)
assert.equal(comments[0].path, 'probe330/log-control.js')
assert.match(comments[0].body, debug ? /请核对取整行为/ : /Check the rounding behavior/)
assert.equal(comments[0].user.login, 'github-actions[bot]')
console.log('Verified diagnostic fixture ' + variant + ' with real sanitized logs and a published review')
