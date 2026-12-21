export function receiptSubtotal(receipts, catalog) {
  return receipts.reduce((total, receipt) => {
    const entry = catalog.find(product => product.sku === receipt.sku)
    return total + (entry?.cents ?? 0) * receipt.quantity
  }, 0)
}
