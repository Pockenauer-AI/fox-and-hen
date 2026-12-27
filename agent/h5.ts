import { nodes, jumps, neighbors, type GameState, type Move } from '../src/engine/index.ts'
import { directedDistance, locked } from '../src/agents/evaluation.ts'
import { rules } from '../src/exact/schema.ts'
const bit = nodes.map((n) => 2 ** n.id),
  home = nodes.filter((n) => n.house).map((n) => n.id),
  d = rules('D')
const has = (mask: number, i: number) => (i === 32 ? mask >= 4294967296 : !!(mask & bit[i]))
const paths = nodes.map((n) => nodes.map((q) => directedDistance(d, n.id, q.id)))
const steps = neighbors.map((list, i) => list.filter((j) => nodes[j].y <= nodes[i].y))
const dist = nodes.map((n) => nodes.map((q) => Math.max(Math.abs(n.x - q.x), Math.abs(n.y - q.y))))
export const names = [
  'bias',
  'surplus',
  'nine',
  'ten',
  'house',
  'vacant access',
  'progress',
  'top protected',
  'central mass',
  'connections',
  'fox exits',
  'tighter fox',
  'joint pressure',
  'fox proximity',
  'fox separation',
  'house guards',
  'forward',
  'lateral',
  'jump sites',
  'capture length',
  'paths',
  'forced',
  'material threat',
  'entry now',
  'initiative',
  'uncovered entry',
  'victims',
  'loose',
  'forward freedom',
  'mobile foxes',
  'access x house',
  'protection x jump',
  'capture x thin',
]
export type Model = { w: number[]; wdl: number[][]; mode: 'smooth' | 'steps' | 'linear'; mix: number }
export function vector(s: GameState, m: readonly Move[]) {
  const h = Number(s.hens),
    f = Number(s.foxes),
    occ = h + f,
    hen = s.turn === 'hens'
  const a = 31 - Math.clz32(f & -f),
    b = f >= 4294967296 ? 32 : 31 - Math.clz32(f)
  let hCount = 0,
    house = 0,
    forward = 0,
    lateral = 0,
    connections = 0,
    loose = 0,
    mass = 0,
    progress = 0,
    access = 0,
    free = 0
  const outside: number[] = []
  for (let i = 0; i < 33; i++)
    if (has(h, i)) {
      hCount++
      const q = nodes[i]
      if (q.house) house++
      else outside.push(i)
      mass += 3 - Math.abs(q.x - 3)
      progress += 6 - q.y
      let allies = 0
      for (const j of neighbors[i]) if (has(h, j)) allies++
      connections += allies
      loose += +(allies === 0)
      for (const j of steps[i])
        if (!has(occ, j)) {
          if (nodes[j].y === q.y) lateral++
          else {
            forward++
            free += +(dist[a][j] > 1 && dist[b][j] > 1)
          }
        }
    }
  let guards = 0,
    uncovered = 0
  for (const j of home)
    if (!has(h, j)) {
      let v = 12
      for (const i of outside) v = Math.min(v, paths[i][j])
      access += v
      guards += +(Math.min(dist[a][j], dist[b][j]) <= 1)
      uncovered += +(v === 1 && Math.min(dist[a][j], dist[b][j]) > 1)
    }
  let exits = 0,
    tight = 9,
    open = 0,
    near = 0,
    mobile = 0
  for (const i of [a, b]) {
    let n = 0
    for (const j of neighbors[i])
      if (!has(occ, j)) n++
      else if (has(h, j)) near++
    for (const j of jumps[i]) if (has(h, j.over) && !has(occ, j.to)) open++
    tight = Math.min(tight, n)
    exits += n
    mobile += +(n > 0)
  }
  let cap = 0,
    victims = 0,
    num = 0
  if (!hen && m[0]?.captures.length)
    for (const x of m) {
      cap = Math.max(cap, x.captures.length)
      num++
      for (const j of x.captures) if (!has(victims, j)) victims += bit[j]
    }
  let threatened = 0
  for (let x = victims >>> 0; x; x &= x - 1) threatened++
  const protect = locked(s.hens) / 6
  return [
    1,
    (hCount - 9) / 11,
    +(hCount === 9),
    +(hCount === 10),
    house / 9,
    access / 30,
    progress / 60,
    protect,
    mass / 36,
    connections / 66,
    exits / 12,
    tight / 6,
    +(!open && exits <= 2),
    near / 10,
    dist[a][b] / 6,
    guards / 6,
    forward / 12,
    lateral / 10,
    open / 4,
    cap / 4,
    Math.min(1, num / 6),
    m.length === 1 ? (hen ? -1 : 1) : 0,
    +(hCount - cap < 9),
    +(hen && house === 8 && m.some((u) => nodes[u.path[0]].house && !nodes[u.from].house)),
    hen ? 1 : -1,
    uncovered / 4,
    threatened / 6,
    loose / 6,
    free / 12,
    mobile / 2,
    (access * house) / 180,
    (protect * open) / 4,
    cap / (hCount - 8),
  ]
}
const strategic = [
  -255, 360, -165, -54, 300, -105, 130, 100, 66, 74, -90, -28, 140, 12, 16, -75, 18, 8, -95, -390, -50,
  17, -780, 720, 7, 60, -45, -55, 35, -28, -36, 10, -165,
]
export function dot(a: readonly number[], w: readonly number[]) {
  let total = 0
  for (let i = 0; i < w.length; i++) total += a[i] * w[i]
  return total
}
export function phase(x: number[], m: Model) {
  const late = Math.max(0, Math.min(1, 1 - x[1] * 2)) * (0.6 + 0.4 * x[4])
  return m.mode === 'linear' ? 1 : m.mode === 'steps' ? +(late >= 0.65) : late
}
export function score(x: number[], model: Model) {
  const mix = model.mix * phase(x, model)
  const value = dot(x, strategic) * (1 - mix) + dot(x, model.w) * mix
  if (!Number.isFinite(value)) throw Error('Invalid H5 score')
  return Math.round(Math.max(-8900, Math.min(8900, value)) * 1000) / 1000
}
export const h5 = (model: Model) => (s: GameState, m: readonly Move[]) => score(vector(s, m), model)
export { strategic }
