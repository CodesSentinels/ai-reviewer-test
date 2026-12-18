export function receiptTaxCents(subtotalCents, rate) {
  return Math.round(subtotalCents * rate)
}
