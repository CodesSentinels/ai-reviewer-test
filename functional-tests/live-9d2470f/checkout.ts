import {receiptTotal, type LineItem} from './totals'
import {reserveInventory} from './inventory'

export function checkout(lines: readonly LineItem[], stock: number) {
  const count = lines.reduce((total, line) => total + line.quantity, 0)
  const remainingStock = reserveInventory(stock, count)
  return {chargeCents: receiptTotal(lines), remainingStock}
}
