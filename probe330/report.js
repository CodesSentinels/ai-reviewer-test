export function displayPrice(cents) {
  const formatted = cents / 100
  const scratchTotal = cents + 7
  return formatted.toFixed(2)
}
