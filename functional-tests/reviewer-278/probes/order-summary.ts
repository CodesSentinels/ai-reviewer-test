import { orderTotal } from './order-total'

// The formatter converts integer cents to dollars for display.
export function orderSummary(subtotalCents: number): string {
  return `Total: $${(orderTotal(subtotalCents) / 100).toFixed(2)}`
}
