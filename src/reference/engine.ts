// Audit oracle. No runtime imports. Lines are transcribed from the board in reading order.
import type { GameResult, Move, Rules, Side } from '../engine/types.ts'

export const rows = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8, 9, 10, 11, 12],
  [13, 14, 15, 16, 17, 18, 19],
  [20, 21, 22, 23, 24, 25, 26],
  [27, 28, 29],
  [30, 31, 32],
]
const columns = [
  [6, 13, 20],
  [7, 14, 21],
  [0, 3, 8, 15, 22, 27, 30],
  [1, 4, 9, 16, 23, 28, 31],
  [2, 5, 10, 17, 24, 29, 32],
  [11, 18, 25],
  [12, 19, 26],
]
const diagonals = [
  [0, 4, 10, 18, 26],
  [2, 4, 8, 14, 20],
  [6, 14, 22, 28, 32],
  [12, 18, 24, 28, 30],
  [8, 16, 24],
  [10, 16, 22],
]
export const coop = [0, 1, 2, 3, 4, 5, 8, 9, 10]
export const ids = rows.flat()
export const rank = ids.map((id) => rows.findIndex((row) => row.includes(id)))
export const reflect = ids.map((id) => rows[rank[id]].toReversed()[rows[rank[id]].indexOf(id)])
export const rays = ids.map(() => [] as { next: number; beyond?: number }[])
for (const line of [...rows, ...columns, ...diagonals]) {
  for (const direction of [line, line.toReversed()]) {
    for (let i = 0; i < direction.length - 1; i++)
      rays[direction[i]].push({ next: direction[i + 1], beyond: direction[i + 2] })
  }
}

export type Cell = '.' | 'H' | 'F'
export interface Board {
  readonly cells: readonly Cell[]
  readonly turn: Side
  readonly history?: ReadonlyMap<string, number>
}
export function signature(p: Board) {
  return p.cells.join('') + p.turn
}
export function root(cells: readonly Cell[], turn: Side, rules: Rules): Board {
  const p = { cells, turn }
  return rules.threefold ? { ...p, history: new Map([[signature(p), 1]]) } : p
}
export function opening(rules: Rules) {
  return root(
    [...('...' + '...' + '..F.F..' + 'HHHHHHH' + 'HHHHHHH' + 'HHH' + 'HHH')] as Cell[],
    'hens',
    rules,
  )
}
export function identity(p: Board) {
  return p.history ? JSON.stringify([signature(p), [...p.history].sort()]) : signature(p)
}

function henStep(a: number, b: number, r: Rules) {
  if (rank[b] < rank[a]) return true
  if (rank[b] > rank[a]) return false
  switch (r.sideways) {
    case 'none':
      return false
    case 'all':
      return true
    case 'entrance':
      return (
        (a === 6 && b === 7) || (a === 7 && b === 8) || (a === 11 && b === 10) || (a === 12 && b === 11)
      )
  }
}
function hens(cells: readonly Cell[]) {
  let n = 0
  for (const c of cells) if (c === 'H') n++
  return n
}

// Breadth-first expansion on copied boards. Move the jumping fox on every hop.
function chains(cells: readonly Cell[], from: number, r: Rules): Move[] {
  const completed: Move[] = []
  const queue = [{ cells, at: from, path: [] as number[], captures: [] as number[] }]
  for (let i = 0; i < queue.length; i++) {
    const q = queue[i]
    const before = queue.length
    if (!q.path.length || hens(q.cells) > 8) {
      for (const { next, beyond } of rays[q.at]) {
        if (beyond === undefined || q.cells[next] !== 'H' || q.cells[beyond] !== '.') continue
        const copy = q.cells.slice()
        copy[q.at] = '.'
        copy[next] = '.'
        copy[beyond] = 'F'
        queue.push({
          cells: copy,
          at: beyond,
          path: q.path.concat(beyond),
          captures: q.captures.concat(next),
        })
      }
    }
    if (q.path.length && (before === queue.length || !r.mandatoryContinuation))
      completed.push({ from, path: q.path, captures: q.captures })
  }
  return completed
}

export function analyze(p: Board, r: Rules): { result: GameResult; moves: Move[] } {
  if (!!p.history !== r.threefold) throw Error('Expected matching history mode')
  const stop = (result: GameResult) => ({ result, moves: [] as Move[] })
  if (coop.every((id) => p.cells[id] === 'H')) return stop({ winner: 'hens', reason: 'henhouse' })
  if (hens(p.cells) <= 8) return stop({ winner: 'foxes', reason: 'too-few-hens' })
  const walking: Move[] = [],
    taking: Move[] = []
  const fox = p.turn === 'foxes'
  for (const from of ids) {
    if (p.cells[from] !== (fox ? 'F' : 'H')) continue
    for (const { next } of rays[from]) {
      if (p.cells[next] === '.' && (fox || henStep(from, next, r)))
        walking.push({ from, path: [next], captures: [] })
    }
    if (fox) taking.push(...chains(p.cells, from, r))
  }
  if (!walking.length && !taking.length)
    return stop(
      fox ? { winner: 'hens', reason: 'foxes-blocked' } : { winner: 'foxes', reason: 'hens-blocked' },
    )
  if (p.history?.get(signature(p)) === 3) return stop({ winner: 'draw', reason: 'threefold' })
  return { result: null, moves: taking.length && r.mandatoryCapture ? taking : walking.concat(taking) }
}

// Replay an action returned by analyze. Validation at the public boundary is separate.
export function replay(p: Board, m: Move): Board {
  const cells = p.cells.slice()
  let at = m.from
  for (let i = 0; i < m.path.length; i++) {
    const to = m.path[i]
    const over = m.captures[i]
    cells[to] = cells[at]
    cells[at] = '.'
    if (over !== undefined) cells[over] = '.'
    at = to
  }
  const next: Board = { cells, turn: p.turn === 'foxes' ? 'hens' : 'foxes' }
  if (!p.history) return next
  const history = new Map(p.history)
  const key = signature(next)
  history.set(key, 1 + (history.get(key) ?? 0))
  return { ...next, history }
}
export function apply(p: Board, m: Move, r: Rules) {
  const match = analyze(p, r).moves.find(
    (a) =>
      a.from === m.from &&
      a.path.length === m.path.length &&
      a.captures.length === m.captures.length &&
      a.path.every((v, i) => v === m.path[i]) &&
      a.captures.every((v, i) => v === m.captures[i]),
  )
  if (!match) throw Error('Illegal reference move')
  return replay(p, match)
}
