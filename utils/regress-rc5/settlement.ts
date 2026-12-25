import {calcFee} from './fees'

export interface Settlement {
  orderId: string
  /** 商家到账金额，单位：元 */
  payout: number
}

export function settle(orderId: string, amountYuan: number): Settlement {
  const fee = calcFee(amountYuan)
  return {orderId, payout: amountYuan - fee}
}
