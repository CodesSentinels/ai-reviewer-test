import { orderTotal } from './order-total'

export function orderSummary(subtotalCents: number): string {
  return `Total: $${(orderTotal(subtotalCents) / 100).toFixed(2)}`
}
