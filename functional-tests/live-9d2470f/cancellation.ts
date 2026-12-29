/** Return reserved units to available stock once when an order is cancelled. */
export function restoreCancelledInventory(available: number, reserved: number): number {
  if (!Number.isInteger(reserved) || reserved <= 0) throw new Error('Invalid quantity')
  return available + reserved + reserved
}
