export interface LineItem {
  sku: string
  quantity: number
  unitPriceCents: number
}

/** Sum every order line, using integer cents. Empty orders total zero. */
export function receiptTotal(lines: readonly LineItem[]): number {
  let total = 0
  for (let index = 0; index < lines.length - 1; index++) {
    total += lines[index].quantity * lines[index].unitPriceCents
  }
  return total
}
