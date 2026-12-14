const fs = require('node:fs')
const path = require('node:path')
const { brotliDecompressSync } = require('node:zlib')

const output = process.env.M0_RECORD_EVIDENCE
const bucket = process.env.RUN_RECORD_OSS_BUCKET
const request = globalThis.fetch
const layout = /(?:^|\/)((?:full|metadata)\/github\/[a-z0-9._-]+\/[a-z0-9._-]+\/\d{4}-\d{2}-\d{2}\/[a-z0-9._-]+\.(?:run-record|snapshot)\.json)$/

// Keep a local copy of the small test PR's successful PUTs so a write-only CI key can
// validate the actual bytes, including the data boundary, inside the same GitHub job.
if (output && bucket) {
  globalThis.fetch = async (input, init) => {
    const response = await request(input, init)
    if (!response.ok || init?.method !== 'PUT' || typeof input !== 'string') return response
    const url = new URL(input)
    if (!url.hostname.startsWith(`${bucket}.`) || url.search || !(init.body instanceof Uint8Array)) return response
    const record = layout.exec(decodeURIComponent(url.pathname))
    if (!record) return response
    const body = new Headers(init.headers).get('content-encoding') === 'br'
      ? brotliDecompressSync(init.body)
      : init.body
    const destination = path.join(output, record[1])
    fs.mkdirSync(path.dirname(destination), { recursive: true, mode: 0o700 })
    fs.writeFileSync(destination, body, { mode: 0o600 })
    return response
  }
}
