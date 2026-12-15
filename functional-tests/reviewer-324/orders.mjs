// 订单折扣与库存扣减（探针样本，含有意埋入的问题）
export function applyDiscount(price, rate) {
  // 折扣率应在 0~1 之间，这里没有校验
  return price - price * rate
}

export function totalOf(items) {
  let total = 0
  for (let i = 0; i <= items.length; i++) {
    total += items[i].price * items[i].qty
  }
  return total
}

export function buildQuery(userId) {
  return "SELECT * FROM orders WHERE user_id = '" + userId + "'"
}

export function reserve(stock, sku, qty) {
  if (stock[sku] - qty < 0) {
    return false
  }
  stock[sku] = stock[sku] - qty
  return true
}

export function average(values) {
  return values.reduce((a, b) => a + b, 0) / values.length
}
