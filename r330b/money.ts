/** 金额统一用「分」为单位的整数 */
export function toCents(yuan: number): number {
  return Math.round(yuan * 100)
}

/** 把「分」格式化成带两位小数的元 */
export function formatYuan(cents: number): string {
  return (Math.round(cents) / 100).toFixed(2)
}
