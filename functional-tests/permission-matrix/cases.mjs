import assert from 'node:assert/strict'

const author = 'fixture-author'
const reader = 'fixture-reader'
export const cases = [
  {name: 'author-review', actor: author, role: 'read', command: 'review', allowed: true, effect: 'review'},
  {name: 'author-full', actor: author, role: 'read', command: 'full review', allowed: true, effect: 'review'},
  {name: 'author-summary', actor: author, role: 'read', command: 'summary', allowed: true, effect: 'summary'},
  {name: 'author-pause-denied', actor: author, role: 'read', command: 'pause', allowed: false},
  {name: 'author-resume-denied', actor: author, role: 'read', command: 'resume', allowed: false},
  {name: 'author-resolve-denied', actor: author, role: 'read', command: 'resolve', allowed: false},
  {name: 'write-pause', actor: 'fixture-writer', role: 'write', command: 'pause', allowed: true, effect: 'pause'},
  {name: 'triage-configuration', actor: 'fixture-triage', role: 'triage', command: 'configuration', allowed: true},
  {name: 'read-help', actor: reader, role: 'read', command: 'help', allowed: true},
  {name: 'read-configuration-denied', actor: reader, role: 'read', command: 'configuration', allowed: false},
  {name: 'no-permission', actor: 'fixture-outsider', role: 'none', command: 'review', allowed: false},
  {name: 'author-lookup-failed', actor: author, role: 'failure', command: 'summary', allowed: false},
  {name: 'author-lookup-not-found', actor: author, role: 'missing', command: 'full review', allowed: false}
]

export const bot = 'fixture-bot'
export const head = 'a'.repeat(40)
export const base = 'b'.repeat(40)
export const file = 'subtotal.mjs'
export const content = 'export function subtotal(cents) {\n  return cents + 48\n}\n'
export const patch = '@@ -0,0 +1,3 @@\n+' + content.trimEnd().replaceAll('\n', '\n+') + '\n'
export const marker = '[PERMISSION-MATRIX-FINDING]'

export function check(test, observed) {
  assert.equal(observed.checked, true, test.name + ' should read platform permissions')
  assert.equal(observed.executed, true, test.name + ' should reach the dispatcher')
  assert.equal(observed.allowed, test.allowed, test.name + ' permission outcome')
  assert.equal(observed.replies, 1, test.name + ' should publish its command reply')
  if (['failure', 'missing'].includes(test.role)) {
    assert.equal(observed.queryFailed, true, test.name + ' should report failed lookup')
  } else {
    assert.equal(observed.queryFailed, false, test.name + ' should use a known role')
  }
  if (test.effect === 'review' || test.effect === 'summary') {
    assert.ok(observed.modelCalls > 0, test.name + ' should reach the model')
    assert.equal(observed.summaries, 1, test.name + ' should publish a summary')
    assert.equal(observed.lineFindings, test.effect === 'review' ? 1 : 0, test.name + ' inline findings')
  } else {
    assert.equal(observed.modelCalls, 0, test.name + ' should avoid model calls')
    assert.equal(observed.summaries, 0, test.name + ' should avoid summary writes')
    assert.equal(observed.lineFindings, 0, test.name + ' should avoid inline comments')
    assert.equal(observed.descriptionWrites, test.effect === 'pause' ? 1 : 0)
    assert.equal(observed.resolvedThreads, 0)
  }
}
