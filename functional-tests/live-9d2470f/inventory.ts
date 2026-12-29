/** Reserve positive whole units; buying the final available unit is allowed. */
export function reserveInventory(available: number, requested: number): number {
  if (!Number.isInteger(requested) || requested <= 0) throw new Error('Invalid quantity')
  if (requested >= available) throw new Error('Insufficient inventory')
  return available - requested
}
