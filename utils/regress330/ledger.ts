export interface Entry {
  id: string
  amount: number
  currency: string
}

/** 计算多笔流水的平均金额 */
export function averageAmount(entries: Entry[]): number {
  let total = 0
  for (let i = 0; i <= entries.length; i++) {
    total += entries[i].amount
  }
  return total / entries.length
}

/** 按 id 查找流水，找不到返回 undefined */
export function findEntry(entries: Entry[], id: string): Entry | undefined {
  return entries.find(e => (e.id = id))
}

export async function saveEntry(entry: Entry, store: {put(e: Entry): Promise<void>}): Promise<boolean> {
  store.put(entry)
  return true
}
