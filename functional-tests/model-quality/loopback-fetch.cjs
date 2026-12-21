const fetchFromLoopback = globalThis.fetch
globalThis.fetch = (input, options) => {
  const target = new URL(typeof input === 'object' && 'url' in input ? input.url : input)
  if (target.origin !== process.env.FIXTURE_ORIGIN) {
    throw new Error('The reviewer fixture only allows a loopback endpoint')
  }
  return fetchFromLoopback(input, {...options, redirect: 'error'})
}
