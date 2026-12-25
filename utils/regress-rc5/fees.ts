/** 平台手续费率 */
const FEE_RATE = 0.015

/** 计算手续费，单位：元，保留两位小数 */
export function calcFee(amountYuan: number): number {
  return Math.round(amountYuan * FEE_RATE * 100) / 100
}
