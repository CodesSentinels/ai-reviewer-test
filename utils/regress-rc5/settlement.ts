import {calcFee} from './fees'

export interface Settlement {
  orderId: string
  /** 商家到账金额，单位：元 */
  payout: number
  settledAt: string
}

export function settle(orderId: string, amountYuan: number, now = new Date()): Settlement {
  const fee = calcFee(amountYuan)
  const payout = (Math.round(amountYuan * 100) - fee) / 100
  return {orderId, payout, settledAt: now.toISOString()}
}
