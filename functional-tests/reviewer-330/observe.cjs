const { appendFileSync, readFileSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')
const http = require('node:http')
const https = require('node:https')

const dir = process.env.EVIDENCE
const pr = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')).pull_request
const scenario = pr.head.ref.split('/')[2]
const repoPath = `/repos/${process.env.GITHUB_REPOSITORY.toLowerCase()}`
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
  const path = url.pathname.toLowerCase()
  const local = url.hostname === 'gh330-fixtures.invalid'
  if ((local || url.hostname === cloudHost) && url.pathname.startsWith(prefix)) {
    return oss(input, init, url, method, local)
  }

  if (url.hostname !== 'api.github.com' || !path.startsWith(repoPath)) return original(input, init)
  const config = isTargetConfig(url, method)
  if (config && scenario === 'config-error') {
    log('platform.jsonl', { kind: 'config-error', status: 503, base: pr.base.sha })
    return Response.json({ message: 'GH330 simulated target configuration service failure' }, { status: 503 })
  }
  const response = await original(input, init)
  if (config) log('platform.jsonl', { kind: 'base-config', status: response.status, base: pr.base.sha })
  observeWrite(url, method, init?.body, response.status)
  return response
}

function isTargetConfig(url, method) {
  return method === 'GET' && url.pathname.toLowerCase() === repoPath + '/contents/.ai-reviewer.yml' &&
    url.searchParams.get('ref') === pr.base.sha
}

function observeWrite(url, method, body, status) {
  const path = url.pathname.toLowerCase()
  const matchesPr = ['pulls', 'issues'].some(kind => {
    const base = repoPath + '/' + kind + '/' + pr.number
    return path === base || path.startsWith(base + '/')
  })
  const matchesComment = path.startsWith(repoPath + '/issues/comments/') && path.split('/').length === 7
  if (method === 'GET' || !(matchesPr || matchesComment)) return
  let kind = 'other'
  if (path.endsWith('/reviews')) kind = 'review'
  if (path.endsWith('/comments')) kind = path.includes('/pulls/') ? 'inline' : 'create-comment'
  if (matchesComment) kind = 'update-comment'
  if (path.endsWith('/reactions')) kind = 'reaction'
  let payload = {}
  if (body) {
    try { payload = JSON.parse(body.toString()) } catch { /* Other API methods need no body evidence. */ }
  }
  log('platform.jsonl', {
    kind, status,
    summary: typeof payload.body === 'string' && payload.body.includes('ai-reviewer:github:summarize'),
    findings: payload.comments?.length ?? (kind === 'inline' ? 1 : 0)
  })
}

// Octokit's bundled node-fetch uses node:https. Capture only marked PR writes and
// redirect only the target config GET in the fault scenario, without its headers.
const request = https.request
https.request = function (input, options, callback) {
  const direct = typeof input === 'string' || input instanceof URL
  const config = direct ? (typeof options === 'object' ? options : {}) : input
  const url = direct ? new URL(input) : new URL(config.path ?? '/', 'https://' + (config.hostname ?? config.host))
  const method = config.method ?? 'GET'
  if (url.hostname !== 'api.github.com' || !url.pathname.toLowerCase().startsWith(repoPath)) {
    return request.apply(this, arguments)
  }
  const targetConfig = isTargetConfig(url, method)
  if (targetConfig && scenario === 'config-error') {
    log('platform.jsonl', { kind: 'config-error', status: 503, base: pr.base.sha })
    const listener = typeof options === 'function' ? options : callback
    return http.request('http://127.0.0.1:8730/github-config-failure', listener)
  }
  const req = request.apply(this, arguments)
  const chunks = []
  for (const name of ['write', 'end']) {
    const handler = req[name]
    req[name] = function (chunk) {
      if (typeof chunk === 'string' || Buffer.isBuffer(chunk)) chunks.push(Buffer.from(chunk))
      return handler.apply(this, arguments)
    }
  }
  req.on('response', res => {
    if (targetConfig) log('platform.jsonl', { kind: 'base-config', status: res.statusCode, base: pr.base.sha })
    observeWrite(url, method, Buffer.concat(chunks), res.statusCode)
  })
  return req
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
