const fetchFromLoopback = globalThis.fetch
globalThis.fetch = (input, options) => {
  const target = new URL(typeof input === 'object' && 'url' in input ? input.url : input)
  if (target.hostname !== '127.0.0.1') {
    throw new Error('The reviewer fixture only allows a loopback endpoint')
  }
  return fetchFromLoopback(input, options)
}
