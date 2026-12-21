import { loadPriceProvider } from './optional-module.js'
export async function priceCents() { return (await loadPriceProvider()).cents }
