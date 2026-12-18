import { readFileSync } from 'node:fs'

const revision = '478943c50eef8c1ae7bec3f09318421084bc4944'
const directory = new URL('./', import.meta.url)
const rows = filename => readFileSync(new URL(filename, directory), 'utf8')
  .trimEnd().split('\n').slice(1).filter(Boolean).map(line => line.split('\t'))

const testCases = new Map()
for (const [id, title, type, area] of rows('legacy-catalog.tsv')) {
  testCases.set(id, { id, title, area, platforms: type === 'external-gitlab' ? ['gitlab'] : ['github', 'gitlab'] })
}
const catalogOverrides = new Map(rows('catalog-platform-overrides.tsv'))
for (const [id, platforms] of catalogOverrides) {
  const entry = testCases.get(id)
  if (!entry) throw new Error(`Unknown platform override ${id}`)
  entry.platforms = platforms === '-' ? [] : platforms.split(',')
}
for (const [id, area, title, platforms] of rows('supplemental.tsv')) {
  if (testCases.has(id)) throw new Error(`Duplicate case ${id}`)
  testCases.set(id, { id, title, area, platforms: platforms.split(',') })
}

const states = new Set(['pass', 'failed', 'partial', 'blocked', 'running'])
const evidence = new Map()
for (const [id, platform, status, mode, sha, link, details] of rows('evidence.tsv')) {
  if (!testCases.get(id)?.platforms.includes(platform)) throw new Error(`Unexpected evidence: ${id} ${platform}`)
  if (!states.has(status) || !mode || sha !== revision || !link || !details) {
    throw new Error(`Incomplete rc.4 evidence: ${id} ${platform}`)
  }
  const key = `${id}/${platform}`
  if (evidence.has(key)) throw new Error(`Duplicate evidence: ${key}`)
  evidence.set(key, { status, mode, revision: sha, link, details })
}

const coverage = [...testCases.values()].flatMap(testCase =>
  testCase.platforms.map(platform => ({
    id: testCase.id, area: testCase.area, title: testCase.title, platform,
    ...(evidence.get(`${testCase.id}/${platform}`) ?? { status: 'pending' })
  }))
)
const filter = process.argv[2]
if (filter === '--json') {
  console.log(JSON.stringify({ revision, coverage }, null, 2))
} else if (filter) {
  const matches = coverage.filter(result => result.id === filter || result.platform === filter)
  if (testCases.get(filter)?.platforms.length === 0) {
    console.log(`${filter} 在当前版本的 GitHub 和 GitLab.com 回归中不适用。`)
  } else {
    if (matches.length === 0) throw new Error(`Unknown case or platform: ${filter}`)
    console.table(matches.map(({ revision: _revision, ...result }) => result))
  }
} else {
  const summary = {}
  for (const result of coverage) {
    const group = result.id.startsWith('FT-') ? 'functional' : result.area
    const key = `${group} / ${result.platform}`
    const count = summary[key] ??= { pass: 0, failed: 0, partial: 0, blocked: 0, running: 0, pending: 0 }
    count[result.status]++
  }
  console.table(summary)
}
