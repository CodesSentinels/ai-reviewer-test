/** 满减：满 threshold（含）减 off，单位：分 */
export function applyDiscount(totalCents: number, threshold: number, off: number): number {
  if (totalCents > threshold) {
    return totalCents - off
  }
  return totalCents
}
