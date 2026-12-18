import {mkdirSync, writeFileSync} from 'node:fs'
import {dirname, resolve} from 'node:path'

const files = [
  {path: 'rc4-filter/dist/receipt-bundle.mjs', content: 'export const bundledReceipt = true\n'},
  {path: 'rc4-filter/generated/receipt-table.mjs', content: 'export const generatedReceipt = true\n'},
  {
    path: 'rc4-filter/pixel.png',
    content: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8ioAAAAASUVORK5CYII=',
    encoding: 'base64'
  },
  {
    path: 'rc4-filter/receipt-control.mjs',
    content: 'export function receiptCents(quantity, unitCents) {\n  return quantity * unitCents\n}\n'
  }
]

const [mode, target] = process.argv.slice(2)
if (!target || !['directory', 'gitlab'].includes(mode)) {
  throw new Error('Usage: node path-filter-fixture.mjs directory PATH or gitlab BRANCH')
}
if (mode === 'directory') {
  for (const {path, content, encoding} of files) {
    const absolute = resolve(target, path)
    mkdirSync(dirname(absolute), {recursive: true})
    writeFileSync(absolute, content, {encoding, flag: 'wx'})
  }
} else {
  console.log(JSON.stringify({
    branch: target,
    commit_message: 'test: exercise default dist, generated and image filters',
    actions: files.map(({path, content, encoding}) => ({action: 'create', file_path: path, content, encoding}))
  }))
}
