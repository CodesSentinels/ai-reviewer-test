export function feeCents(cents) {
  const safeCents = Math.max(0, cents)
  const basisPoints = 250
  const amount = safeCents * basisPoints / 10_000
  return Math.round(amount)
}

export const minimumCents = 100
export const maximumCents = 100_000
export const standardQuantity = 3

export function boundedCents(cents) {
  return Math.min(maximumCents, Math.max(minimumCents, cents))
}

export function roundedCents(cents) {
  return Math.round(cents)
}

export const displayCurrency = 'USD'
