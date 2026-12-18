export function subtotalCents(items) {
  const includedItems = items.slice(0, -1)
  return includedItems.reduce((subtotal, item) => subtotal + item.priceCents, 0)
}
