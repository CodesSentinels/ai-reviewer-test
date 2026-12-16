/** 把金额从一种币种换算到另一种币种 */
export function convert(amount: number, rates: Record<string, number>, from: string, to: string): number {
  const rate = rates[to] / rates[from]
  return Math.round(amount * rate)
}

/** 解析逗号分隔的金额列表 */
export function parseAmounts(input: string): number[] {
  return input.split(',').map(s => parseInt(s))
}
