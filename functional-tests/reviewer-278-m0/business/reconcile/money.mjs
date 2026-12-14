export function assertCents(cents) {
  if (!Number.isSafeInteger(cents) || cents <= 0) throw new RangeError('Expected positive integer cents')
}

export function sumCents(a, b) {
  const sum = a + b
  if (!Number.isSafeInteger(sum) || sum < 0) throw new RangeError('Balance exceeds integer range')
  return sum
}
