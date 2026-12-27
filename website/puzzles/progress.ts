export const utcDay = (ms = Date.now()) => Math.floor(ms / 86400000)
export const daily = (day: number, count: number) => (((day - 20819) % count) + count) % count
export const progressKey = 'fox-hen.puzzles.v1'
export type Progress = {
  version: 1
  attempts: number[]
  hints: number[]
  reveals: number[]
  solved: number[]
  days: number[]
  recent: number[]
  last?: number
}
export function empty(): Progress {
  return { version: 1, attempts: [], hints: [], reveals: [], solved: [], days: [], recent: [] }
}
export function decode(text: string | null, count: number): Progress {
  if (!text) return empty()
  if (text.length > 100000) throw Error('limit')
  const input = JSON.parse(text),
    p = empty()
  if (input.version !== 1) throw Error('version')
  for (const field of ['attempts', 'hints', 'reveals', 'solved', 'days', 'recent'] as const) {
    const a = input[field]
    if (
      !Array.isArray(a) ||
      a.length > (field === 'days' ? 4000 : count) ||
      !a.every((x) => Number.isSafeInteger(x) && x >= 0 && x < (field === 'days' ? 100000 : count))
    )
      throw Error('id')
    p[field] = [...new Set<number>(a)]
  }
  if (Number.isInteger(input.last) && input.last >= 0 && input.last < count) p.last = input.last
  return p
}
export function streak(days: number[], day: number) {
  const done = new Set(days)
  let i = done.has(day) ? day : day - 1,
    n = 0
  while (done.has(i--)) n++
  return n
}
