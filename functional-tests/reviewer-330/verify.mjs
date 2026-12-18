import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { brotliDecompressSync } from 'node:zlib'
import { attempt, bodyProbe, dir, event, isCommand, modelProbe, pr, scenario, sourceProbe, token, usagePath } from './shared.mjs'

const failures = []
const checks = []
function check(condition, message) {
  checks.push({ pass: Boolean(condition), message })
  if (!condition) failures.push(message)
}
const read = name => existsSync(join(dir, name)) ? readFileSync(join(dir, name), 'utf8') : ''
const jsonl = name => read(name).trim().split('\n').filter(Boolean).map(s => JSON.parse(s))
const log = read('action.log')
const exit = read('exit')
const model = jsonl('model.jsonl')
const requests = model.filter(m => m.kind === 'request')
const oss = jsonl('oss.jsonl')
const writes = jsonl('platform.jsonl')
const reports = jsonl('usage.jsonl').flatMap(u => u.events)
const name = process.env.GITHUB_REPOSITORY
const api = (path, fields = []) => JSON.parse(execFileSync('gh', ['api', ...fields, `repos/${name}/${path}`], { encoding: 'utf8' }))
const list = path => api(path, ['--paginate', '--slurp']).flat()
const summaries = list(`issues/${pr.number}/comments?per_page=100`).filter(c =>
  c.body.includes('ai-reviewer:github:summarize -->') ||
  (scenario === 'legacy' && c.body.includes('summarize by AI Reviewer -->')))
const inline = list(`pulls/${pr.number}/comments?per_page=100`)
const comments = isCommand ? list(`issues/${pr.number}/comments?per_page=100`) : []
const probes = inline.filter(c => /\[GH330-[a-z0-9-]+\]/.test(c.body))
const runSummary = read('summary.md')
const inputIds = new Set(requests.filter(m => !m.injectedError).map(m => m.id))
const inventory = await fetch('http://127.0.0.1:8730/inventory').then(r => r.json())
const recorded = []
for (const object of inventory) {
  const response = await fetch(`http://127.0.0.1:8730/object/${encodeURIComponent(object.key)}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  check(response.ok, 'Listed OSS fixture object is readable')
  recorded.push({ label: object.key.includes('.snapshot.') ? 'snapshot' : 'run-record', bytes, encoding: object.encoding })
}
for (const object of oss.filter(o => o.kind === 'cloud-object')) {
  recorded.push({ ...object, bytes: readFileSync(join(dir, `cloud-${object.label}`)) })
}
const decoded = recorded.map(object => ({
  label: object.label,
  text: (object.encoding === 'br' ? brotliDecompressSync(object.bytes) : object.bytes).toString('utf8')
}))
const parsed = decoded.map(object => ({ ...object, json: JSON.parse(object.text) }))
const findings = file => probes.filter(c => c.body.includes(`[GH330-${file}]`))
const head = pr.head.sha
const summary = summaries[0]?.body ?? ''
const reviewed = summary.match(/<!-- ai-reviewer:github:commit-ids-reviewed-start -->([\s\S]*?)<!-- ai-reviewer:github:commit-ids-reviewed-end -->/)?.[1].match(/[a-f0-9]{40}/g) ?? []
const invalid = scenario.startsWith('bad-')
const canStartPaused = !isCommand && ['stale', 'command'].includes(scenario)
// A re-run keeps the original event payload. The reviewer reads the current PR state.
const currentBody = canStartPaused && attempt > 1 ? api(`pulls/${pr.number}`).body : pr.body
const paused = canStartPaused && currentBody?.includes('state: paused')
const outdated = isCommand && scenario === 'stale'
const nonReviewCommand = isCommand && !['stale', 'command'].includes(scenario)
const ignoreProbe = !isCommand && scenario === 'core' && pr.body?.includes('@ai-reviewer: ignore')
const count = (label, expected) => check(parsed.filter(r => r.label === label).length === expected, `OSS inventory has ${expected} ${label} object(s)`)
const noOss = () => {
  check(oss.length === 0, 'Zero OSS write requests were attempted')
  check(inventory.length === 0, 'Independent OSS inventory is empty')
}

check(exit === (invalid ? '1' : '0'), 'Action exit code matches the scenario')
if (!invalid) check(!/::error::|\[ERROR\]/.test(log), 'Action emitted no errors')
if (!invalid && !paused && !outdated && !nonReviewCommand && !ignoreProbe) {
  check(summaries.length === 1, 'Exactly one identified summary comment')
  check(summaries[0]?.user.login === 'codesentinel-review-bot[bot]', 'Summary belongs to expected GitHub App')
  if (!['legacy', 'metadata', 'full'].includes(scenario)) {
    check(reviewed.at(-1) === head, 'Summary records the expected reviewed HEAD')
  }
  check(!summary.includes('in-progress-start'), 'Summary no longer has the in-progress marker')
  check(probes.length > 0, 'Standalone synthetic finding delivered to GitHub')
  check(probes.every(c => c.user.login === 'codesentinel-review-bot[bot]'), 'All probe findings belong to expected GitHub App')
}
if (paused) check(/automation is paused/.test(log) && requests.length === 0, 'Automatic review paused before calling the model')

switch (scenario) {
  case 'legacy':
    noOss()
    check(reports.length === 0 && ['gpt-5.4-nano', 'gpt-5.4-mini'].every(m =>
      requests.some(r => r.model === m)), 'v0.2.1 used the original input models without usage reporting or recording')
    break
  case 'core': {
    noOss()
    check(!/run-record:/.test(log), 'Unset RUN_RECORD does not initialize or warn')
    check(reports.length === 0, 'No usage posted with an unset endpoint')
    if (ignoreProbe) {
      check(/description contains ignore_keyword/.test(log), 'Description marker caused the automatic review to skip')
      check(requests.length === 0 && !writes.some(w => w.status < 300 && w.findings > 0),
        'Ignored HEAD made no model requests or inline review writes')
      check(!reviewed.includes(head), 'Ignored HEAD was not marked reviewed')
      break
    }
    if (isCommand) {
      const replies = [...comments, ...inline].filter(c => c.body.includes(`cmd-reply:${event.comment.id}:`))
      check(replies.length === 1, 'Exactly one bot reply for the original comment ID')
      const help = /\bhelp\b/.test(event.comment.body)
      if (help && attempt > 1) check(/skip duplicate/.test(log), 'Re-delivery of the same command ID was deduplicated')
      else if (help) check(/"command":"help".*"ok":true/.test(log), 'Help dispatched and succeeded')
      else check(/"code":"FORBIDDEN"|insufficient permission|permission denied/i.test(log), 'Read-only non-author was denied')
      break
    }
    check(/openai_light_model: gpt-5\.4-nano/.test(log) && /openai_heavy_model: gpt-5\.4-mini/.test(log) &&
      ['gpt-5.4-nano', 'gpt-5.4-mini'].every(m => requests.some(r => r.model === m)), 'Legacy input model names match actual requests')
    const reviewedPaths = requests.filter(r => r.file).map(r => r.file)
    if (reviewedPaths.includes('resumed')) {
      check(!reviewedPaths.includes('review') && /Will review from commit:/.test(log), 'Review resumed from the prior reviewed HEAD after removing the marker')
      check(findings('resumed').length === 1, 'Resumed source change received an inline finding')
    } else if (reviewedPaths.includes('added')) {
      check(!reviewedPaths.includes('review') && /Will review from commit:/.test(log), 'Incremental run asks the model only about the newly added file')
    } else if (reviewed.length === 1) {
      for (const file of ['note.md', 'filter.test.ts', '__tests__/filter.ts']) {
        check(log.includes(`skip for excluded path: probe330/${file}`), `Default path filter excluded ${file} with a log reason`)
      }
    } else {
      check(findings('review').length === 1 && reviewedPaths.includes('review'), 'Changed line was re-evaluated and the existing finding was retained once')
    }
    const finding = findings('review')[0]
    const id = finding?.body.match(/<!-- ai-reviewer:github:finding:(f_[a-f0-9]{16}(?:_\d+)?) -->/)?.[1]
    check(id, 'GitHub API raw inline comment carries the finding marker')
    if (id) {
      const rendered = api(`pulls/comments/${finding.id}`, ['-H', 'Accept: application/vnd.github.full+json']).body_html
      check(typeof rendered === 'string' && !rendered.replace(/<!--[\s\S]*?-->/g, '').includes(id), 'Rendered GitHub comment hides the finding ID')
    }
    check(/AI Reviewer model usage/.test(runSummary) && /Cost \(USD\)/.test(runSummary) , 'GitHub Job Summary contains the legacy model usage table')
    if (reviewedPaths.includes('added') || reviewed.length === 1) {
      const publication = writes.filter(w => w.status < 300)
      const line = publication.findIndex(w => ['inline', 'review'].includes(w.kind) && w.findings > 0)
      const final = publication.findLastIndex(w => w.summary)
      check(line >= 0 && final > line && publication.filter(w => w.findings > 0).reduce((n, w) => n + w.findings, 0) === 1, 'Published one expected finding before the final summary')
    }
    break
  }
  case 'bad-light':
  case 'bad-heavy':
    check(log.includes(`Configuration error [github:AI_REVIEWER_${scenario.slice(4).toUpperCase()}_MODEL]`), 'Configuration fails at start for the selected model variable')
    check(requests.length === 0 && writes.length === 0, 'No model requests or review writes before ConfigError')
    break
  case 'router':
    check(requests.length > 1 && requests.every(m => m.chat && m.model === 'deepseek-chat') &&
      requests.some(m => m.file === 'review'), 'Mastra routed summary and deep review through Chat Completions')
    check(/model usage: total: .*input [1-9]/.test(log), 'Router reports nonzero input tokens')
    break
  case 'readonly': {
    const reads = requests.filter(r => r.file === 'readonly')
    check(reads.length > 9 && ['read_file', 'list_directory', 'search_code'].every(t => reads.some(r => r.type === t && log.includes(`[code_tools] ${t}`))), 'Read-only tools ran beyond the old eight-round limit')
    break
  }
  case 'tools': {
    const shell = requests.filter(r => r.file === 'shell')
    check(shell.filter(r => r.type === 'shell_call').length === 9 && shell.at(-1)?.tools === 0 &&
      /Withdrawing tools.*shell turn budget/.test(log), 'Shell budget is followed by a tool-free conclusion request')
    check(parsed.find(r => r.label === 'run-record')?.json.files?.some(f => f.path === 'probe330/shell.js' && f.endState === 'complete'), 'Recorded shell review ended in complete')
    check(shell.some(r => r.shellClean) && !log.includes(usagePath), 'Endpoint was absent from the shell and its full URL was absent from logs')
    check(reports.length === inputIds.size && new Set(reports.map(r => r.eventId)).size === inputIds.size &&
      reports.every(r => inputIds.has(r.eventId) && r.inputTokens > 0), 'Exactly one nonzero usage event per model response')
    check(/AI Reviewer model usage/.test(runSummary) && /Cost \(USD\)/.test(runSummary) && /\$[\d.]+/.test(runSummary), 'GitHub Job Summary shows model usage with explicitly configured prices')
    check(['gh330-light', 'gh330-heavy'].every(m => requests.some(r => r.model === m) && log.includes(m)), 'Both model variables switch logged and actual model names')
    break
  }
  case 'usage-failure':
    check(reports.length > 0 && /token usage not reported: .*HTTP 503/.test(log) && findings('review').length === 1, 'Usage service failure only warns and the finding still publishes')
    break
  case 'metadata':
  case 'full':
    count('run-record', 1)
    count('snapshot', scenario === 'full' ? 1 : 0)
    check(requests.some(r => r.injectedError), 'Model service received the error-echo probe')
    check(decoded.every(r => !r.text.includes(token)), 'Synthetic secret is absent from all decoded objects')
    if (scenario === 'metadata') {
      check(decoded.every(r => [sourceProbe, bodyProbe, modelProbe].every(p => !r.text.includes(p))), 'Metadata and its errors exclude source, PR body and raw model response probes')
    } else {
      check(decoded.some(r => r.label === 'snapshot' && r.text.includes(sourceProbe)), 'Decoded full snapshot contains the source marker')
      check(decoded.some(r => r.label === 'run-record' && r.text.includes('[redacted:') && r.text.includes(modelProbe)), 'Full run record retains model text and redacts the echoed secret')
    }
    break
  case 'large':
    count('run-record', 1)
    count('snapshot', 1)
    check(oss.some(o => o.label === 'snapshot' && o.phase === 'init' && o.encoding === 'br') &&
      oss.filter(o => o.label === 'snapshot' && o.phase === 'part' && o.status === 200).length >= 2 &&
      oss.some(o => o.label === 'snapshot' && o.phase === 'complete' && o.status === 200), 'Cloud OSS acknowledged Brotli multipart snapshot upload')
    check(decoded.some(r => r.label === 'snapshot' && r.text.includes(sourceProbe)), 'Acknowledged compressed snapshot bytes decode and contain the PR source')
    break
  case 'hosted-off':
    noOss()
    check(/GITHUB_HOSTED|GitHub-hosted/.test(log), 'Hosted runner recorded the missing opt-in reason')
    break
  case 'invalid-config':
    count('run-record', 1)
    count('snapshot', 1)
    check(/only "off" is supported.*ignored/.test(log), 'Invalid repository run_record value warns and recording continues')
    break
  case 'optout':
    noOss()
    check(/sets run_record: off/.test(log) &&
      writes.some(w => w.kind === 'base-config' && w.status === 200 && w.base === pr.base.sha), 'Repository opt-out came from the target branch, despite its deletion on the PR head')
    break
  case 'config-error':
    noOss()
    check(/could not confirm whether/.test(log) && writes.some(w => w.kind === 'config-error' && w.status === 503), 'Real target config request was intercepted with a service error and failed closed')
    break
  case 'oss-denied':
  case 'oss-timeout':
    check(/recording failed.*review is unaffected/.test(log), 'OSS fault was logged and review continued')
    check(oss.some(o => scenario === 'oss-denied' ? o.status === 403 : o.kind === 'timeout'), 'Expected OSS storage fault occurred')
    check(inventory.length === 0 && findings('review').length > 0 && reviewed.at(-1) === head && summaries.length === 1, 'Review matched the successful control and no orphaned record was stored')
    break
  case 'command':
    noOss()
    if (isCommand) {
      check(/is not recorded \(only PR \/ MR events\)/.test(log) && requests.some(m => m.headSourceRead) &&
        /\[code_tools\] read_file .*probe330\/review.js/.test(log) && reviewed.at(-1) === head, 'Command ran a review against PR HEAD with recording enabled but no recording writes')
    }
    break
  case 'merge':
    if (reviewed.length > 1) check(/contains .*commit\(s\) outside this change request.*falling back to a full review/.test(log), 'Merged external base commit caused a full-review fallback')
    check(!requests.some(r => r.file === 'foreign'), 'Base-only change was excluded from the PR review')
    break
  case 'burst':
    if (findings('h3').length > 0) check(findings('h3').length === 1, 'H3-only change was reviewed and published exactly once')
    break
  case 'stale':
    if (isCommand) {
      check(model.some(r => r.kind === 'held') && model.some(r => r.kind === 'released') &&
        /discarding results/.test(log) && reviewed.at(-1) !== head, 'Late H1 command abandoned its stale result after H2')
    }
    break
  case 'overlap':
    if (isCommand) check(requests.length === 0 &&
      [...comments, ...inline].some(c => c.body.includes(`cmd-reply:${event.comment.id}:review`) && c.body.includes('only when automatic reviews are paused')), 'Authorized command during automatic review replied without rerunning the review')
    else check(findings('review').length === 1, 'Concurrent automatic review published one finding')
    break
  case 'cancel':
    check(attempt > 1 && findings('review').length === 1, 'Same HEAD was reviewed once after the cancelled attempt')
    break
}

const result = {
  harness: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  issue: 330, scenario, pr: pr.html_url, head, base: pr.base.sha,
  run: `https://github.com/${name}/actions/runs/${process.env.GITHUB_RUN_ID}`,
  attempt, event: process.env.GITHUB_EVENT_NAME,
  revision: execFileSync('git', ['-C', process.env.REVIEWER, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  summary: summaries.map(c => ({ id: c.id, updatedAt: c.updated_at })), reviewed,
  comments: probes.map(c => ({
    id: c.id, path: c.path, createdAt: c.created_at, originalCommit: c.original_commit_id,
    originalLine: c.original_line, currentLine: c.line,
    findingId: c.body.match(/<!-- ai-reviewer:github:finding:(f_[a-f0-9]{16}(?:_\d+)?) -->/)?.[1] ?? null
  })),
  modelRequests: requests.length,
  inlineReviewWrites: writes.filter(w => w.status < 300 && w.findings > 0).length,
  ossRequests: oss.length, objects: decoded.length, checks
}
writeFileSync(join(dir, 'result.json'), JSON.stringify(result, null, 2) + '\n')
for (const check of checks) console.log(`${check.pass ? 'PASS' : 'FAIL'} ${check.message}`)
if (failures.length) process.exitCode = 1
