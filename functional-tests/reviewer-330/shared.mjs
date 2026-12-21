import { appendFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const dir = process.env.EVIDENCE
export const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'))
export const pr = event.pull_request
const branch = /^test\/330\/([a-z-]+)(?:\/[-a-z0-9]+)?$/.exec(pr.head.ref)
if (!branch) throw new Error('Unexpected probe ref')
export const scenario = branch[1]
export const isCommand = ['pull_request_review_comment', 'issue_comment'].includes(process.env.GITHUB_EVENT_NAME)
export const attempt = Number(process.env.GITHUB_RUN_ATTEMPT ?? 1)
export const token = 'gh330_fake_key_37ca76fd7a4b47fabb0802dd'
export const sourceProbe = 'GH330_SOURCE_6D455A'
export const bodyProbe = 'GH330_BODY_79D25E'
export const modelProbe = 'GH330_MODEL_F80D30'
export const usagePath = '/usage/330-private-endpoint-c54a6'
export const fixtureDir = 'probe330'
export const holdCases = new Set(['burst', 'stale', 'overlap', 'cancel'])
export const noConfigCases = new Set(['core', 'legacy', 'cancel', 'burst', 'stale', 'overlap', 'merge'])
export const validCases = new Set([
  ...noConfigCases, 'bad-light', 'bad-heavy', 'router', 'readonly', 'tools', 'usage-failure',
  'metadata', 'full', 'large', 'hosted-off', 'invalid-config', 'optout',
  'config-error', 'oss-denied', 'oss-timeout', 'command'
])
if (!validCases.has(scenario)) throw new Error(`Unknown scenario: ${scenario}`)

export function append(name, value) {
  appendFileSync(join(dir, name), JSON.stringify({ at: new Date().toISOString(), ...value }) + '\n')
}
