const { appendFileSync, readFileSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')

const dir = process.env.EVIDENCE
const pr = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')).pull_request
const scenario = pr.head.ref.split('/')[2]
const original = globalThis.fetch
const multipart = new Map()
const prefix = `/${process.env.RUN_RECORD_OSS_PREFIX}/`
const cloudHost = `${process.env.RUN_RECORD_OSS_BUCKET}.oss-${process.env.RUN_RECORD_OSS_REGION}.aliyuncs.com`
const log = (name, details) => appendFileSync(join(dir, name), JSON.stringify({
  at: new Date().toISOString(), ...details
}) + '\n')

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input)
  const method = init?.method ?? (input instanceof Request ? input.method : 'GET')
  const local = url.hostname === 'gh330-fixtures.invalid'
  if ((local || url.hostname === cloudHost) && url.pathname.startsWith(prefix)) {
    return oss(input, init, url, method, local)
  }
  return original(input, init)
}

async function oss(input, init, url, method, local) {
  const headers = new Headers(init?.headers)
  const encoding = headers.get('content-encoding')
  const phase = url.searchParams.has('partNumber') ? 'part'
    : url.searchParams.has('uploads') ? 'init'
      : url.searchParams.has('uploadId') ? (method === 'DELETE' ? 'abort' : 'complete') : 'put'
  const label = /\.(run-record|snapshot)\.json$/.exec(url.pathname)?.[1] ?? 'other'
  log('oss.jsonl', { kind: 'request', phase, label, encoding })
  if (scenario === 'oss-denied') {
    log('oss.jsonl', { kind: 'response', phase, label, status: 403 })
    return new Response('<Error><Code>AccessDenied</Code><Message>GH330 fixture</Message></Error>', { status: 403 })
  }
  if (scenario === 'oss-timeout') {
    // AbortSignal's deadline is unref'd. A real pending socket would keep Node alive.
    const pendingSocket = setInterval(() => {}, 1000)
    try {
      if (!init.signal.aborted) {
        await new Promise(resolve => init.signal.addEventListener('abort', resolve, { once: true }))
      }
    } finally {
      clearInterval(pendingSocket)
    }
    log('oss.jsonl', { kind: 'timeout', phase, label })
    throw init.signal.reason
  }

  const response = await original(local ? `http://127.0.0.1:8730${url.pathname}${url.search}` : input, init)
  log('oss.jsonl', { kind: 'response', phase, label, status: response.status, encoding })
  if (!local && response.ok) {
    if (phase === 'put') capture(label, [Buffer.from(init.body)], encoding)
    if (phase === 'init') multipart.set(url.pathname, { parts: [], encoding })
    if (phase === 'part') multipart.get(url.pathname).parts[Number(url.searchParams.get('partNumber')) - 1] = Buffer.from(init.body)
    if (phase === 'complete') {
      const { parts, encoding: initialEncoding } = multipart.get(url.pathname)
      capture(label, parts, initialEncoding)
      multipart.delete(url.pathname)
    }
  }
  return response
}

function capture(label, buffers, encoding) {
  writeFileSync(join(dir, `cloud-${label}`), Buffer.concat(buffers), { mode: 0o600 })
  log('oss.jsonl', { kind: 'cloud-object', label, encoding })
}
