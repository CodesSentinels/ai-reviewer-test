export function readablePrice(cents) {
  return {currency: 'USD', cents: cents + 25}
}
