// R10（ai-reviewer#330 A14）用的本地转发代理：只在同一个 job 内运行，监听 127.0.0.1。
// 原样转发到 api.github.com；当 GITHUB_RUN_ATTEMPT 等于 FAIL_ATTEMPT 时，
// 拒绝正文含 FAIL_MARKER 的行评写入（createReview / createReviewComment），模拟持续写入失败。
import http from 'node:http'
import https from 'node:https'
import {appendFileSync} from 'node:fs'

const PORT = 8899
const FAIL_MARKER = process.env.FAIL_MARKER ?? '[A14-P2]'
const failing = process.env.GITHUB_RUN_ATTEMPT === (process.env.FAIL_ATTEMPT ?? '1')
const LOG = process.env.PROXY_LOG ?? '/tmp/fail-proxy.log'
const log = s => appendFileSync(LOG, `${new Date().toISOString()} ${s}\n`)
log(`start attempt=${process.env.GITHUB_RUN_ATTEMPT} failing=${failing}`)

http
  .createServer((req, res) => {
    const chunks = []
    req.on('data', c => chunks.push(c))
    req.on('end', () => {
      const body = Buffer.concat(chunks)
      const isCommentWrite =
        req.method === 'POST' && /\/pulls\/\d+\/(comments|reviews)$/.test(req.url.split('?')[0])
      if (failing && isCommentWrite && body.toString('utf8').includes(FAIL_MARKER)) {
        log(`INJECT 422 ${req.method} ${req.url}`)
        res.writeHead(422, {'content-type': 'application/json'})
        res.end(JSON.stringify({message: 'Validation Failed (injected by R10 fail-proxy)', status: '422'}))
        return
      }
      log(`pass ${req.method} ${req.url}`)
      const headers = {...req.headers, host: 'api.github.com'}
      delete headers['content-length']
      if (body.length > 0) headers['content-length'] = String(body.length)
      const up = https.request(
        {host: 'api.github.com', port: 443, method: req.method, path: req.url, headers},
        r => {
          res.writeHead(r.statusCode ?? 502, r.headers)
          r.pipe(res)
        }
      )
      up.on('error', e => {
        log(`upstream error ${e}`)
        res.writeHead(502)
        res.end()
      })
      up.end(body)
    })
  })
  .listen(PORT, '127.0.0.1', () => log(`listening ${PORT}`))
