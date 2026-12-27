import { nodes, neighbors, type GameState, type Move } from '../src/engine/index.ts'
import { raw, flip, successor, generate, board } from '../src/perf/moves.ts'
import { inputs, encoding } from '../learning/features.ts'
import { locked } from '../src/agents/evaluation.ts'
import { ref, code } from './io.ts'
export const N = encoding.length,
  A = 20 + 4 * 33
export const sign = (s: GameState) => (s.turn === 'hens' ? 1 : -1)
export const features = (s: GameState, v: readonly Move[]) => inputs(s, v, true)
export function moveFeatures(s: GameState, moves: readonly Move[]) {
  const k = raw(s),
    image = flip(k),
    home = locked(s.hens),
    replies: Move[] = []
  const path = (m: Move) => code(m, ref.reflect)
  return moves.map((m) => {
    const c = successor(k, m),
      t = generate(c, 'D', replies),
      child = board(c)
    const r: number[] = []
    const push = (i: number, x: number) => {
      if (x) r.push(i, x)
    }
    // A reflection-fixed board shares parameters between reflected paths. Its legal tokens remain distinct.
    const rev = image < k || (image === k && path(m) < code(m))
    const cell = (i: number) => (rev ? ref.reflect[i] : i)
    const from = nodes[m.from],
      to = nodes[m.path.at(-1)!]
    const cap = Math.max(0, ...replies.map((x) => x.captures.length))
    const delta = from.y - to.y,
      own = s.turn === 'hens' ? child.hens : child.foxes
    const fraction = (mask: bigint) =>
      neighbors[to.id].reduce((n, j) => n + +!!(nodes[j].bit & mask), 0) / 6
    push(0, +!!t && t?.winner === s.turn ? 1 : 0)
    push(1, +(!!t && t.winner !== s.turn))
    push(2, +to.house - +from.house)
    push(3, delta / 2)
    push(4, +!delta)
    push(5, (Math.abs(from.x - 3) - Math.abs(to.x - 3)) / 3)
    push(6, m.captures.length / 3)
    push(7, +!!cap)
    push(8, cap / 3)
    push(9, replies.length / 15)
    push(10, +(replies.length === 1))
    push(11, (locked(child.hens) - home) / 3)
    push(12, fraction(own))
    push(13, fraction(child.foxes))
    push(14, neighbors[to.id].length / 8)
    push(15, +(!cap && delta > 0))
    push(16, +(to.house && !cap))
    push(17, +!!replies.find((x) => x.captures.includes(to.id)))
    push(18, to.y / 6)
    push(19, +!!m.captures.length)
    push(20 + cell(m.from), 1)
    push(53 + cell(to.id), 1)
    for (const [j, z] of m.path.entries()) push(86 + cell(z), 2 ** -j)
    for (const [j, z] of m.captures.entries()) push(119 + cell(z), 2 ** -j)
    return Float32Array.from(r)
  })
}
export function normalized(values: number[], temperature = 1) {
  if (
    !values.length ||
    !(temperature > 0 && Number.isFinite(temperature)) ||
    !values.every(Number.isFinite)
  )
    throw Error('invalid logits')
  const best = Math.max(...values)
  const scores = values.map((x) => Math.exp(Math.max(-70, (x - best) / temperature)))
  // Deterministic sum even if reflection changes enumeration order.
  const z = scores
    .slice()
    .sort((x, y) => x - y)
    .reduce((a, b) => a + b, 0)
  return scores.map((x) => x / z)
}
export function sample(probs: number[], u: number) {
  if (
    !probs.length ||
    !probs.every((x) => Number.isFinite(x) && x >= 0) ||
    Math.abs(probs.reduce((x, y) => x + y, 0) - 1) > 1e-6 ||
    !(u >= 0 && u < 1)
  )
    throw Error('invalid distribution')
  for (let j = 0; j < probs.length; j++) if ((u -= probs[j]) < 0) return j
  return probs.findLastIndex((x) => x > 0)
}
