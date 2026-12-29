import {
  count,
  house,
  jumps,
  neighbors,
  nodes,
  positionKey,
  type GameState,
  type Move,
} from '../src/engine/index.ts'
import { placement } from '../src/engine/repetition.ts'
import { features } from '../reinforcement/encoding.ts'
import { raw } from '../src/perf/moves.ts'

// Only the H8V leaf depends on these three history features. Never reuse
// values of search nodes, actual terminals or proofs under this reduced key.
export function memoValue(leaf: ReturnType<typeof compileValue>) {
  const values = new Map<number, number>()
  return (s: GameState, moves: readonly Move[]) => {
    const visits = s.visits!
    const context = (visits[positionKey(s)] - 1) * 32 +
      Number(Object.values(visits).includes(2)) * 16 +
      Math.min(16, Object.keys(visits).length) - 1
    // At most 33 + 11 + 6 bits. Only nonterminal legal leaf states enter.
    const key = raw(placement(s)) * 64 + context
    const hit = values.get(key)
    if (hit !== undefined) return hit
    const result = leaf(s, moves)
    if (values.size >= 16384) values.clear()
    values.set(key, result)
    return result
  }
}

// H8-R-1. Keep the offline feature order, including quiet geometric mobility
// (legal mobility is a separate input in the common encoder).
function vector(s: GameState, moves: readonly Move[]) {
  let inner = 0,
    outer = 0,
    release = 0,
    entry = 0,
    gaps = 0,
    adj = 0,
    trap = 0
  const occ = s.foxes | s.hens
  for (const x of nodes) {
    if (s.foxes & x.bit) {
      const freedom = neighbors[x.id].filter((i) => !(occ & nodes[i].bit)).length
      if (x.house) {
        inner += freedom
        for (const j of jumps[x.id]) {
          if (!(s.hens & nodes[j.over].bit)) continue
          if (!(occ & nodes[j.to].bit)) release++
          else if (s.hens & nodes[j.to].bit)
            gaps += neighbors[j.to].filter(
              (i) => nodes[i].y <= nodes[j.to].y && !(occ & nodes[i].bit),
            ).length
        }
      } else {
        outer += freedom
        adj += neighbors[x.id].filter((i) => s.hens & nodes[i].bit).length
        trap += Number(freedom <= 1)
      }
    } else if (x.house && !(occ & x.bit)) entry++
  }
  const strategic = [
    count(s.foxes & house),
    inner,
    outer,
    release,
    entry,
    gaps,
    adj,
    trap,
    count(s.hens & house),
    count(s.hens) - 9,
  ]
  const visits = s.visits!
  return [
    ...features(placement(s), moves),
    ...strategic.map((v) => v / 8),
    visits[positionKey(s)] - 1,
    Number(Object.values(visits).includes(2)),
    Math.min(1, Object.keys(visits).length / 16),
  ]
}

// The locked checkpoint uses a single tanh layer. Only WDL and distance
// weights are needed for leaf evaluation. No policy weights go to the client.
export function compileValue(data: ArrayBuffer) {
  if (data.byteLength !== 3292 * 4) throw Error('Invalid H8V dimensions')
  const view = new DataView(data)
  const w = Float32Array.from({ length: 3292 }, (_, i) => view.getFloat32(4 * i, true))
  if (!w.every(Number.isFinite)) throw Error('Invalid H8V weights')
  const h = new Float64Array(24)
  function output(k: number) {
    let v = w[3288 + k]
    for (let j = 0; j < 24; j++) v += h[j] * w[3192 + k * 24 + j]
    return v
  }
  return (s: GameState, moves: readonly Move[]) => {
    const x = vector(s, moves)
    if (x.length !== 132) throw Error('Incompatible H8V inputs')
    for (let i = 0; i < 24; i++) {
      let v = w[3168 + i]
      for (let j = 0; j < 132; j++) v += w[i * 132 + j] * x[j]
      h[i] = Math.tanh(v)
    }
    const f = Math.exp(output(0)),
      d = Math.exp(output(1)),
      a = Math.exp(output(2))
    const scale = 1 - 0.18 / (1 + Math.exp(-output(3)))
    const value = (600 * scale * (a - f)) / (a + f + d)
    return Math.round(value * 1000) / 1000
  }
}
