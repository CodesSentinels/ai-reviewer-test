import assert from 'node:assert/strict'

const root = new URL(process.argv[2] ?? 'http://127.0.0.1:4217')
const seededRun = 'seeded-paginate-off-by-one'

async function request(path, query = {}, init = {}) {
  const url = new URL(path, root)
  url.search = new URLSearchParams(query)
  const response = await fetch(url, init)
  assert.equal(response.status, 200, `${url.pathname}: ${response.status}`)
  return response
}

const {reports} = await (await request('/eval-reports/list')).json()
assert.ok((await (await request('/eval-reports')).text()).includes('/eval-reports/list'))
for (const kind of ['baseline', 'compare']) {
  const report = reports.find(entry => entry.kind === kind)
  assert.ok(report, `Missing ${kind} report`)
  const preview = await (await request('/eval-reports/file', {id: report.id})).text()
  assert.match(preview, /^# /)
  const download = await request('/eval-reports/file', {id: report.id, download: '1'})
  assert.match(download.headers.get('content-disposition'), /^attachment; filename=/)
  assert.equal(await download.text(), preview)
  const json = await request('/eval-reports/file', {id: report.id, format: 'json', download: '1'})
  assert.match(json.headers.get('content-disposition'), /\.json"$/)
  const document = await json.json()
  if (kind === 'compare') assert.equal(document.items.length, 8)
  console.log(`PASS Studio ${kind} report preview and Markdown/JSON downloads`)
}

const rescan = await request('/sync-monitor/rescan', {}, {
  method: 'POST', headers: {'content-type': 'application/json'}, body: '{}'
})
const {files, errors} = await rescan.json()
assert.ok(files >= 4)
assert.deepEqual(errors, [])
const {stats} = await (await request('/sync-monitor/status')).json()
assert.ok(stats)
assert.ok((await (await request('/snapshots')).text()).includes('/snapshots/list'))

const {rows, total} = await (await request('/snapshots/list', {limit: '50'})).json()
assert.equal(rows.length, total)
assert.ok(rows.length >= 4)
const time = row => row.startedAt ?? row.capturedAt
assert.ok(rows.every((row, index) => Number.isFinite(time(row)) && (index === 0 || time(rows[index - 1]) >= time(row))))
const page = await (await request('/snapshots/list', {limit: '1', offset: '1'})).json()
assert.deepEqual(page.rows, rows.slice(1, 2))

const {rows: matches} = await (await request('/snapshots/list', {tier: 'full', q: seededRun})).json()
assert.ok(matches.length > 0)
assert.ok(matches.every(row => row.tier === 'full' && row.id.includes(seededRun)))
const selected = matches.find(row => row.recordPath && row.snapshotPath)
assert.ok(selected, 'Expected a paired full-tier record and snapshot')
const query = {tier: selected.tier, id: selected.id}
const detail = await (await request('/snapshots/detail', query)).json()
assert.equal(detail.row.id, selected.id)
assert.ok(detail.record && detail.snapshot)
const snapshot = await request('/snapshots/file', {...query, kind: 'snapshot', download: '1'})
assert.match(snapshot.headers.get('content-disposition'), /\.snapshot\.json"$/)
assert.equal((await snapshot.json()).id, selected.id)
const facets = await (await request('/snapshots/facets')).json()
assert.ok(facets.repos.some(entry => entry.repo === `${selected.platform}:${selected.repo}`))
console.log(`PASS Studio local rescan, recent-first order, pagination, filters, details and snapshot download (${total} rows)`)
const {datasets} = await (await request('/api/datasets')).json()
assert.ok(datasets.some(dataset => dataset.id === 'mock-v1'))
console.log('PASS Studio dataset API lists the experiment dataset')
