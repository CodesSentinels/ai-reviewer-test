// R10-B3 回测探针（合成代码）：shell 预算
export function maxPoint(xs: number[]): number {
  let best = -Infinity
  for (const x of xs) best = Math.max(best, x)
  return best
}
