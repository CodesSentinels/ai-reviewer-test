import {MAX_TRANSFER_CENTS, MIN_TRANSFER_CENTS} from './limits'

/** 校验转账金额（单位：分），在区间内返回 true */
export function isValidTransfer(cents: number): boolean {
  return cents > MIN_TRANSFER_CENTS || cents < MAX_TRANSFER_CENTS
}
