export function estimateLegacyFee(items) {
  return items.reduce((total, {price, quantity}) => total + price * quantity, 0)
}
