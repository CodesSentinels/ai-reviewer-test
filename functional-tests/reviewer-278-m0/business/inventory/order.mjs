export function canonicalOrder({ id, lines }) {
  if (typeof id !== 'string' || !id.trim() || !Array.isArray(lines) || !lines.length) {
    throw new TypeError('An order id and at least one line are required')
  }
  const quantities = new Map()
  for (const { sku, quantity } of lines) {
    if (typeof sku !== 'string' || !sku.trim() || !Number.isSafeInteger(quantity) || quantity < 1) {
      throw new TypeError('A line must contain a SKU and a positive integer quantity')
    }
    const normalized = sku.trim().toUpperCase()
    const total = (quantities.get(normalized) ?? 0) + quantity
    if (!Number.isSafeInteger(total)) throw new RangeError('Order quantity overflow')
    quantities.set(normalized, total)
  }
  const items = [...quantities].sort(([a], [b]) => a.localeCompare(b))
  return { id: id.trim(), items, fingerprint: JSON.stringify(items) }
}
