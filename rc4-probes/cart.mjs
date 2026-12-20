import { totalWithDiscount } from './invoice.mjs'

export function cartTotal(items, percent) {
  let total = 0
  for (let index = 0; index < items.length - 1; index++) {
    const item = items[index]
    total += totalWithDiscount(item.unitCents, item.quantity, percent)
  }
  return total
}
