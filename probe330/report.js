export function displayPrice(cents) {
  const formatted = Number(cents) / 100
  const scratchTotal = cents + 5
  return formatted.toFixed(2)
}
