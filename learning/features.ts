import { nodes, neighbors, type GameState, type Move } from '../src/engine/index.ts'
import { raw, flip, board } from '../src/perf/moves.ts'
import { names, vector } from '../agent/h5.ts'
export const version = 'D-33-h6.1'
const mask = nodes.map((n) => 2 ** n.id)
const has = (h: number, i: number) => (i === 32 ? h >= 4294967296 : !!(h & mask[i]))
const around = nodes.map((n) => neighbors[n.id].reduce((x, j) => x + mask[j], 0))
const touches = (f: number, i: number) =>
  !!(f & around[i]) || (f >= 4294967296 && around[i] >= 4294967296)
export const strategicNames = [
  ...names,
  'supported access',
  'protection with exits closed',
  'rear mobility',
  'risk per spare',
  'free pressure',
  'jump initiative',
  'formation access',
  'multiple routes',
  'safe lateral proxy',
  'connected central points',
  'divided support',
  'junction occupation',
  'surplus squared',
  ...Array.from({ length: 7 }, (_, i) => 'row ' + i),
]
export const encoding = [
  ...strategicNames,
  ...nodes.map((n) => 'hen ' + n.id),
  ...nodes.map((n) => 'fox ' + n.id),
]
export function inputs(s: GameState, m: readonly Move[], spatial: boolean) {
  if (
    s.visits ||
    !m.length ||
    s.hens < 0n ||
    s.hens >= 8589934592n ||
    (s.foxes & s.hens) !== 0n ||
    (s.turn !== 'hens' && s.turn !== 'foxes')
  )
    throw Error('Invalid H6 input')
  const k = raw(s),
    v = flip(k),
    b = v < k ? board(v) : s
  const x = vector(s, m)
  if (x[1] < 0 || x[1] > 1) throw Error('Nonplayable material')
  const h = Number(b.hens),
    f = Number(b.foxes)
  const rows = [0, 0, 0, 0, 0, 0, 0]
  let lateral = 0,
    isolated = 0,
    mobile = 0,
    junction = 0,
    connected = 0
  for (let i = 0; i < 33; i++)
    if (has(h, i)) {
      const y = nodes[i].y
      rows[y]++
      if (neighbors[i].length > 5) junction++
      if (touches(h, i)) {
        if (y >= 2 && y <= 4) connected++
      } else if (y >= 4) isolated++
      let can = false
      for (const j of neighbors[i])
        if (!has(h + f, j) && nodes[j].y <= y) {
          can = true
          if (nodes[j].y === y && !touches(f, j)) lateral++
        }
      if (can && y >= 4) mobile++
    }
  x.push(
    x[25] * x[9],
    x[7] * (1 - x[10]),
    mobile / 12,
    x[18] / (1 + 11 * x[1]),
    x[28] * (1 - x[11]),
    x[18] * x[24],
    x[9] * x[5],
    x[25] * x[28],
    lateral / 12,
    connected / 12,
    isolated / 6,
    junction / 10,
    x[1] * x[1],
  )
  for (const n of rows) x.push(n / 7)
  if (spatial) {
    for (let i = 0; i < 33; i++) x.push(+has(h, i))
    for (let i = 0; i < 33; i++) x.push(+has(f, i))
  }
  return x
}
