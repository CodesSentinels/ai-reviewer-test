export function normalizeReceiptSubtotal(value) {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.round(value))
}
