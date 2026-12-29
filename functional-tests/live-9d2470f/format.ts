/** Format a whole-cent amount for a receipt. */
export function formatCents(cents: number): string {
  const amount = cents / 100
  return amount.toFixed(2)
}
