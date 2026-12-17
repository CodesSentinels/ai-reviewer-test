import {formatYuan} from './money'

/** 购物车行，price 单位：元 */
export interface Line {
  price: number
  qty: number
}

export function cartTotalLabel(lines: Line[]): string {
  const total = lines.reduce((s, l) => s + l.price * l.qty, 0)
  return `合计 ¥${formatYuan(total)}`
}
