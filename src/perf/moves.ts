// Internal only. Inputs are validated history-free boards. Never accept user-supplied actions.
import {
  nodes,
  neighbors,
  jumps,
  house,
  mirrorId,
  type GameState,
  type Move,
  type GameResult,
} from '../engine/index.ts'
import { rules, type Variant } from '../exact/schema.ts'
export const radix = 2 ** 33
const bits = nodes.map((n) => 2 ** n.id)
function has(bits: number, id: number) {
  return id === 32 ? bits >= 4294967296 : !!(bits & (1 << id))
}
function pop(bits: number) {
  let x = bits >>> 0
  x -= (x >>> 1) & 0x55555555
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333)
  return (Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24) + Number(bits >= 4294967296)
}
const steps = neighbors.map((list, from) =>
  list.map((to) => Object.freeze({ from, path: Object.freeze([to]), captures: Object.freeze([]) })),
)
const hen = (v: Variant) =>
  steps.map((list, i) =>
    list.filter((m) => {
      const a = nodes[i],
        b = nodes[m.path[0]]
      return (
        b.y < a.y ||
        (b.y === a.y &&
          (v === 'D' || (v === 'E' && a.y === 2 && !a.house && Math.abs(b.x - 3) < Math.abs(a.x - 3))))
      )
    }),
  )
const hens = { D: hen('D'), F: hen('F'), E: hen('E') }
const first: number[] = [],
  second: number[] = [],
  pairMask: number[] = []
const pair = (a: number, b: number) => (a < b ? (b * (b - 1)) / 2 + a : (a * (a - 1)) / 2 + b)
for (let b = 1; b < 33; b++)
  for (let a = 0; a < b; a++) {
    first.push(a)
    second.push(b)
    pairMask.push(bits[a] + bits[b])
  }
const swapped = first.map((a, i) => pair(mirrorId[a], mirrorId[second[i]]))
const reflected = [0, 11, 22].map((s) =>
  Float64Array.from({ length: 2048 }, (_, n) => {
    let v = 0
    for (let j = 0; j < 11; j++) if (n & (1 << j)) v += bits[mirrorId[s + j]]
    return v
  }),
)
export function flip(key: number) {
  const head = Math.floor(key / radix),
    h = key - head * radix
  return (
    (2 * swapped[head >>> 1] + (head & 1)) * radix +
    reflected[0][h & 2047] +
    reflected[1][(h >>> 11) & 2047] +
    reflected[2][Math.floor(h / 4194304)]
  )
}
export function generate(key: number, v: Variant, out: Move[]): GameResult {
  out.length = 0
  const head = Math.floor(key / radix),
    h = key - head * radix,
    count = pop(h)
  if (count < 9) return { winner: 'foxes', reason: 'too-few-hens' }
  if ((h & Number(house)) === Number(house)) return { winner: 'hens', reason: 'henhouse' }
  const i = head >>> 1,
    a = first[i],
    b = second[i],
    occ = h + pairMask[i]
  if (head % 2 === 0) {
    const table = hens[v]
    let low = h >>> 0
    while (low) {
      const j = 31 - Math.clz32(low & -low)
      for (const m of table[j]) if (!has(occ, m.path[0])) out.push(m)
      low &= low - 1
    }
    if (h >= 4294967296) for (const m of table[32]) if (!has(occ, m.path[0])) out.push(m)
    return out.length ? null : { winner: 'foxes', reason: 'hens-blocked' }
  }
  // Scratch stacks never leave this inspection. Only complete owned copies enter out.
  const path: number[] = [],
    victims: number[] = []
  function visit(from: number, other: number, id: number, mask: number) {
    let extended = false
    if (count - path.length >= 9)
      for (const jump of jumps[id]) {
        const to = jump.to,
          over = jump.over
        if (to === other || !has(mask, over) || has(mask, to)) continue
        extended = true
        path.push(to)
        victims.push(over)
        visit(from, other, to, mask - bits[over])
        path.pop()
        victims.pop()
      }
    if (!extended && path.length) out.push({ from, path: path.slice(), captures: victims.slice() })
  }
  visit(a, b, a, h)
  visit(b, a, b, h)
  if (!out.length) {
    for (const m of steps[a]) if (!has(occ, m.path[0])) out.push(m)
    for (const m of steps[b]) if (!has(occ, m.path[0])) out.push(m)
  }
  return out.length ? null : { winner: 'hens', reason: 'foxes-blocked' }
}
export function successor(key: number, m: Move) {
  const head = Math.floor(key / radix),
    i = head >>> 1,
    to = m.path[m.path.length - 1]
  if (!(head & 1)) return key + radix - bits[m.from] + bits[to]
  const other = first[i] === m.from ? second[i] : first[i]
  let h = key - head * radix
  for (const victim of m.captures) h -= bits[victim]
  return pair(other, to) * 2 * radix + h
}
export function inspector(v: Variant) {
  rules(v)
  return (key: number) => {
    const moves: Move[] = []
    return { result: generate(key, v, moves), moves }
  }
}
export function raw(p: GameState) {
  if (p.visits) throw Error('History unsupported')
  const f = Number(p.foxes),
    lo = f >>> 0,
    a = 31 - Math.clz32(lo & -lo),
    b = f >= 4294967296 ? 32 : 31 - Math.clz32(lo)
  if (!lo || a === b || bits[a] + bits[b] !== f) throw Error('Expected fox pair')
  return (pair(a, b) * 2 + Number(p.turn === 'foxes')) * radix + Number(p.hens)
}
export function board(key: number): GameState {
  const head = Math.floor(key / radix)
  return {
    hens: BigInt(key - head * radix),
    foxes: BigInt(pairMask[head >>> 1]),
    turn: head & 1 ? 'foxes' : 'hens',
  }
}
