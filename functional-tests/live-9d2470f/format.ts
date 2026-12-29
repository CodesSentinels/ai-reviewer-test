/** Format a whole-cent amount for a receipt. */
export function formatCents(cents: number): string {
  const amountInUnits = cents / 100
  return amountInUnits.toFixed(2)
}
