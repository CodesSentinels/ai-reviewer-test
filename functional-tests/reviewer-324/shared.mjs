// 共享的小工具（探针样本，#324）
export const MAX_QTY = 1000 // 他人调整：上限从 100 提到 1000

export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max)
}

export function toCents(amount) {
  return Math.round(amount * 100)
}

export function fromCents(cents) {
  return cents / 100
}

export function formatPrice(cents) {
  return '$' + fromCents(cents).toFixed(2)
}

export function isValidSku(sku) {
  return typeof sku === 'string' && sku.length > 0
}

export function splitBill(totalCents, people) {
  // 按人数平分，余数直接丢弃
  return Math.floor(totalCents / people)
}
