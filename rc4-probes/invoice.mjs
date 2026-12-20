export function subtotal(unitCents, quantity) {
  return unitCents * quantity
}

export function totalWithDiscount(unitCents, quantity, percent) {
  const base = subtotal(unitCents, quantity)
  const discount = Math.floor(base * percent / 100)
  return base + discount
}
