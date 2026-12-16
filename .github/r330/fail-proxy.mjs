// R10（ai-reviewer#330 A14）用的 job 内中间人代理，只监听 127.0.0.1。
// action 这一步设置 HTTPS_PROXY 指向这里（@octokit/action 用它创建 undici ProxyAgent），
// 并用 NODE_EXTRA_CA_CERTS 信任本 job 临时生成的 CA。只有 api.github.com 的连接被解开，
// 其余主机原样透传。GITHUB_RUN_ATTEMPT 等于 FAIL_ATTEMPT 时，拒绝正文含 FAIL_MARKER 的
// 行评写入（createReview / createReviewComment），模拟这一次尝试里持续写入失败。
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import tls from 'node:tls'
import {appendFileSync, readFileSync} from 'node:fs'

const PORT = 8899
const DIR = process.env.CA_DIR ?? '/tmp/r330-ca'
const FAIL_MARKER = process.env.FAIL_MARKER ?? '[A14-P2]'
const failing = process.env.GITHUB_RUN_ATTEMPT === (process.env.FAIL_ATTEMPT ?? '1')
const LOG = process.env.PROXY_LOG ?? '/tmp/fail-proxy.log'
const log = s => appendFileSync(LOG, `${new Date().toISOString()} ${s}\n`)
const key = readFileSync(`${DIR}/leaf.key`)
const cert = readFileSync(`${DIR}/leaf.pem`)
log(`start attempt=${process.env.GITHUB_RUN_ATTEMPT} failing=${failing}`)

const inner = http.createServer((req, res) => {
  const chunks = []
  req.on('data', c => chunks.push(c))
  req.on('end', () => {
    const body = Buffer.concat(chunks)
    const path = req.url.split('?')[0]
    const isCommentWrite = req.method === 'POST' && /\/(pulls\/\d+\/(comments|reviews)|issues\/\d+\/comments)$/.test(path)
    if (failing && isCommentWrite && body.toString('utf8').includes(FAIL_MARKER)) {
      log(`INJECT 422 ${req.method} ${path}`)
      res.writeHead(422, {'content-type': 'application/json'})
      res.end(JSON.stringify({message: 'Validation Failed (injected by R10 fail-proxy)', status: '422'}))
      return
    }
    log(`pass ${req.method} ${path}`)
    const headers = {...req.headers, host: 'api.github.com'}
    delete headers['content-length']
    delete headers.connection
    if (body.length > 0) headers['content-length'] = String(body.length)
    const up = https.request({host: 'api.github.com', port: 443, method: req.method, path: req.url, headers}, r => {
      res.writeHead(r.statusCode ?? 502, r.headers)
      r.pipe(res)
    })
    up.on('error', e => {
      log(`upstream error ${e}`)
      res.writeHead(502)
      res.end()
    })
    up.end(body)
  })
})

const proxy = http.createServer((req, res) => {
  res.writeHead(405)
  res.end()
})
proxy.on('connect', (req, clientSocket, head) => {
  const [host, port] = req.url.split(':')
  if (host === 'api.github.com') {
    clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
    const tlsSocket = new tls.TLSSocket(clientSocket, {isServer: true, key, cert})
    if (head?.length) clientSocket.unshift(head)
    inner.emit('connection', tlsSocket)
    return
  }
  log(`tunnel ${req.url}`)
  const up = net.connect(Number(port || 443), host, () => {
    clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
    if (head?.length) up.write(head)
    up.pipe(clientSocket)
    clientSocket.pipe(up)
  })
  up.on('error', () => clientSocket.destroy())
  clientSocket.on('error', () => up.destroy())
})
proxy.listen(PORT, '127.0.0.1', () => log(`listening ${PORT}`))
