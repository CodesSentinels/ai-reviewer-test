export function feeCents(amount) {
  const rate = 12
  const cents = Math.ceil(amount * rate)
  return cents
}
