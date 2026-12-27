// Every scalar is in the hen perspective. Boundary estimates never become root facts.
export const clamp = (v: number) => Math.max(-1, Math.min(1, v))
export const signed = (x: string) => {
  switch (x) {
    case 'HEN_WIN':
    case 'hens':
      return 1
    case 'FOX_WIN':
    case 'foxes':
      return -1
    case 'DRAW':
      return 0
    default:
      throw Error('Missing outcome')
  }
}
export const potential = (x: ArrayLike<number>) =>
  0.18 * Math.tanh(x[4] + x[7] + x[1] - 0.65 - x[19] - x[10])
export const shapedReward = (reward: number, before: number, after: number) => reward + after - before
export function returns(end: number | null, boot: number[], lambda: number) {
  if (
    !boot.length ||
    !boot.every(Number.isFinite) ||
    !(lambda >= 0 && lambda <= 1) ||
    (end !== null && ![1, -1, 0].includes(end))
  )
    throw Error('bad return')
  const v: number[] = []
  let future = end ?? boot.at(-1)!
  for (let i = boot.length - 1; i >= 0; i--) {
    future = end !== null && i === boot.length - 1 ? end : (1 - lambda) * boot[i] + lambda * future
    v[i] = future
  }
  return v
}
