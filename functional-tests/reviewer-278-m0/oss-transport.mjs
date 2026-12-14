import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'

const { OssClient, ossSettingsFromEnv } = await import(pathToFileURL(process.argv[2]).href)
const settings = ossSettingsFromEnv(process.env)
if ('error' in settings) throw new Error(settings.error)

const date = new Date().toISOString().slice(0, 10)
const repository = process.env.GITHUB_REPOSITORY.toLowerCase()
const base = `full/github/${repository}/${date}/m0-transport-${randomUUID()}`
const requests = []
const client = new OssClient(settings.config, settings.credentials, {
  async fetch(url, init) {
    const { searchParams } = new URL(url)
    const response = await fetch(url, init)
    requests.push({ method: init.method, subresource: [...searchParams.keys()], status: response.status })
    return response
  }
})
const options = { contentType: 'application/json', compress: true, forbidOverwrite: true }
const small = JSON.stringify({ fixture: 'Small receipt ledger', entries: [{ cents: 3499, currency: 'USD' }] })
const large = JSON.stringify({ fixture: 'Binary attachments to a receipt ledger', data: randomBytes(2 * 1024 * 1024).toString('base64') })

await client.putObject(client.keyOf(`${base}-small.probe.json`), small, options)
assert.ok(requests.some(request => request.method === 'PUT' && request.subresource.length === 0 && request.status === 200))
requests.length = 0
const largeKey = client.keyOf(`${base}-large.probe.json`)
await client.putObject(largeKey, large, options)
assert.ok(requests.some(request => request.method === 'POST' && request.subresource.includes('uploads') && request.status === 200))
const parts = requests.filter(request => request.method === 'PUT' && request.subresource.includes('partNumber') && request.status === 200)
assert.ok(parts.length >= 3, 'Expected at least three uploaded parts')
assert.ok(requests.some(request => request.method === 'POST' && request.subresource.includes('uploadId') && request.status === 200))
console.log(`OSS transport verified: Brotli single PUT; multipart init, ${parts.length} parts, complete`)

// The configured CI account may be write-only. A successfully read body is checked byte for byte.
try {
  assert.equal((await client.getObject(largeKey)).toString('utf8'), large)
  console.log('OSS transport verified: downloaded multipart JSON matches the original body')
} catch (error) {
  if (error.status !== 403) throw error
  console.log('CI writer GET returned 403; verify downloads with the OSS reader')
}
