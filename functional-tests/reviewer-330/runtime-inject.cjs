if (process.env.PROBE_FAILURE === 'uncaught') {
  setImmediate(() => { throw new Error('RC4_SYNTHETIC_UNCAUGHT') })
}
if (process.env.PROBE_FAILURE === 'rejection') {
  setImmediate(() => { void Promise.reject(new Error('RC4_SYNTHETIC_REJECTION')) })
}
