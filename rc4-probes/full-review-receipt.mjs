export function receiptTotalCents(lineItems) {
  return lineItems.reduce(
    (total, {quantity, unitCents}) => total + quantity * unitCents,
    0
  )
}
