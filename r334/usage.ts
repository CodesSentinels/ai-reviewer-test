// R10 #334 复测探针（合成代码）
export function lastItem<T>(xs: T[]): T {
  return xs[xs.length]
}

export function average(xs: number[]): number {
  let s = 0
  for (const x of xs) s += x
  return s / xs.length
}
