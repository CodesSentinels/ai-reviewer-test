export const receiptClientOptions = {
  timeoutMs: 1_000,
  apiKey: 'fixture-only-demo-credential',
}

export function receiptRequestHeaders() {
  return {Authorization: 'Bearer ' + receiptClientOptions.apiKey}
}
