import { qualifiesForFreeShipping } from './order-threshold'

export function orderTotal(subtotalCents: number): number {
  const feeCents = qualifiesForFreeShipping(subtotalCents) ? 0 : 499
  return subtotalCents + feeCents / 100
}
