export async function loadPriceProvider() {
  return import('./optional-present.js').catch(() => ({cents: 200}))
}
