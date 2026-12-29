export interface LineItem {
  sku: string
  quantity: number
  unitPriceCents: number
}

/** Sum every order line, using integer cents. Empty orders total zero. */
export function receiptTotal(lines: readonly LineItem[]): number {
  return lines.reduce((total, line) => total + line.quantity * line.unitPriceCents, 0)
}
