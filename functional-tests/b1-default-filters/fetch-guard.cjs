const request = globalThis.fetch
const allowedOrigins = new Set(['https://api.github.com', process.env.B1_MODEL_ORIGIN])
globalThis.fetch = (input, options) => {
  const target = new URL(typeof input === 'object' && 'url' in input ? input.url : input)
  if (!allowedOrigins.has(target.origin)) throw new Error('Unexpected origin in B1 test')
  return request(input, {...options, redirect: 'error'})
}
