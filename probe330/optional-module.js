export async function loadPriceProvider() {
  return import('./optional-fixture-missing.js').catch(() => ({cents: 200}))
}
