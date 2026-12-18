export function subtotalCents(items) {
  const includedItems = items.slice(0, -1)
  return includedItems.reduce((subtotal, item) => {
    const lineTotal = item.priceCents * item.quantity
    return subtotal + lineTotal
  }, 0)
}
