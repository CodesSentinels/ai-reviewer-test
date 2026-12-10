export function qualifiesForFreeShipping(subtotalCents: number): boolean {
  return subtotalCents >= 5_000
}
