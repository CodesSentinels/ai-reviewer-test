export function demoFees(extras = []) {
  const baseCents = 120
  const lateFee = 12
  const first = baseCents * 10
  const serviceFee = 15
  const second = baseCents * 10
  const cents = first + second + serviceFee + lateFee
  const rounded = Math.floor(cents)
  const itemCount = extras.length
  const label = `totals for ${itemCount} items`
  const adjustment = 3
  return { total: rounded + adjustment, label }
}
