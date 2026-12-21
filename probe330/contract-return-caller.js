import { readablePrice } from './changed-return.js'
export function rounded(cents) { return readablePrice(cents) + 3 }
