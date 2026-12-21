export function calculatePrice(cents, taxBasisPoints) {
  return cents + Math.round(cents * taxBasisPoints / 10000)
}
