// R10（ai-reviewer#330 B21）job 内中间人代理，只监听 127.0.0.1，一次性 CA 只在本 job 的 /tmp。
// 只解开 api.github.com：读 .ai-reviewer.yml（GET …/contents/.ai-reviewer.yml）时按 CFG_FAULT 注入故障——
// 500 → 返回 500；hang → 不回包，直到客户端放弃。其余请求原样转发，其余主机原样透传。
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import tls from 'node:tls'
import {appendFileSync, readFileSync} from 'node:fs'

const PORT = 8899
const DIR = process.env.CA_DIR ?? '/tmp/r330-ca'
const FAULT = process.env.CFG_FAULT ?? '500'
const LOG = '/tmp/cfg-proxy.log'
const log = s => appendFileSync(LOG, `${new Date().toISOString()} ${s}\n`)
const key = readFileSync(`${DIR}/leaf.key`)
const cert = readFileSync(`${DIR}/leaf.pem`)
log(`start fault=${FAULT}`)

const inner = http.createServer((req, res) => {
  const chunks = []
  req.on('data', c => chunks.push(c))
  req.on('end', () => {
    const body = Buffer.concat(chunks)
    const path = decodeURIComponent(req.url.split('?')[0])
    if (req.method === 'GET' && /\/contents\/\.ai-reviewer\.yml$/.test(path)) {
      log(`INJECT ${FAULT} ${req.method} ${path}`)
      if (FAULT === 'hang') return
      res.writeHead(500, {'content-type': 'application/json'})
      res.end(JSON.stringify({message: 'Server Error (injected by R10 cfg-proxy)'}))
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
