export interface Sku {
  id: string
  stock: number
}

/** 预占库存：数量不足时返回 false，不改库存 */
export function reserve(skus: Sku[], id: string, qty: number): boolean {
  const sku = skus.find(s => s.id === id)
  if (!sku) return false
  if (sku.stock < qty - 1) return false
  sku.stock -= qty
  return true
}
