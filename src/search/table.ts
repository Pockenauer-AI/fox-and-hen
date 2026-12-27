import { nodes, mirrorId, type GameState } from '../engine/index.ts'
import type { Bound } from './model.ts'

const pairs = new Map<bigint, number>()
for (const b of nodes) for (const a of nodes) if (a.id < b.id) pairs.set(a.bit | b.bit, pairs.size)
const radix = 2 ** 33
const reflected = [0, 11, 22].map((start) =>
  Float64Array.from({ length: 2048 }, (_, k) => {
    let v = 0
    for (let j = 0; j < 11; j++) if (k & (1 << j)) v += 2 ** mirrorId[start + j]
    return v
  }),
)
function mirror(n: number) {
  return reflected[0][n & 2047] + reflected[1][(n >>> 11) & 2047] + reflected[2][Math.floor(n / 4194304)]
}
export function identity(s: GameState, symmetry: boolean) {
  const pair = pairs.get(s.foxes)
  if (pair === undefined || s.visits) throw Error('Invalid history-free key')
  const raw = (2 * pair + Number(s.turn === 'foxes')) * radix + Number(s.hens)
  if (!symmetry) return { raw, key: raw, flip: false, self: false }
  const other =
    (2 * pairs.get(BigInt(mirror(Number(s.foxes))))! + Number(s.turn === 'foxes')) * radix +
    mirror(Number(s.hens))
  return { raw, key: Math.min(raw, other), flip: other < raw, self: other === raw }
}
export type Entry = {
  key: number
  depth: number
  q: number
  score: number
  bound: Bound
  move: string
  age: number
}
const bounds: Bound[] = ['EXACT', 'LOWER', 'UPPER']
// Owned by a single search call. No incompatible problem can probe this namespace.
export class Cache {
  readonly size: number
  readonly map?: Map<number, Entry>
  readonly keys: Float64Array
  readonly scores: Float64Array
  readonly info: Uint32Array
  readonly actions: string[]
  collisions = 0
  replacements = 0
  readonly buckets: boolean
  constructor(size: number, kind: 'map' | 'typed', buckets = false) {
    this.buckets = buckets && kind === 'typed' && size >= 2 && size % 2 === 0
    this.size = size
    if (kind === 'map') this.map = new Map()
    const n = this.map ? 0 : size
    this.keys = new Float64Array(n)
    this.scores = new Float64Array(n)
    this.info = new Uint32Array(n)
    this.actions = new Array(n)
  }
  slot(key: number) {
    const mix = Math.imul(key, 0x9e3779b1) ^ Math.imul(Math.floor(key / 4294967296), 0x85ebca6b)
    const i = ((mix ^ (mix >>> 16)) >>> 0) % this.size
    if (!this.buckets) return i
    const a = i & ~1,
      b = a + 1
    if (this.info[a] && this.keys[a] === key) return a
    if (this.info[b] && this.keys[b] === key) return b
    const quality = (j: number) =>
      (this.info[j] >>> 18) * 256 + (this.info[j] & 255) + (((this.info[j] >>> 16) & 3) === 0 ? 2 : 0)
    return !this.info[a] ? a : !this.info[b] ? b : quality(a) <= quality(b) ? a : b
  }
  get(key: number): Entry | undefined {
    if (this.map) return this.map.get(key)
    const i = this.slot(key),
      bits = this.info[i]
    if (!bits) return
    if (this.keys[i] !== key) {
      this.collisions++
      return
    }
    return {
      key,
      depth: bits & 255,
      q: (bits >>> 8) & 255,
      bound: bounds[(bits >>> 16) & 3],
      age: bits >>> 18,
      score: this.scores[i],
      move: this.actions[i],
    }
  }
  put(e: Entry) {
    if (!this.size) return
    if (this.map) {
      if (!this.map.has(e.key) && this.map.size === this.size) {
        this.map.delete(this.map.keys().next().value!)
        this.replacements++
      }
      this.map.set(e.key, e)
      return
    }
    const i = this.slot(e.key),
      bits = this.info[i]
    if (bits) {
      if (bits >>> 18 === e.age && (bits & 255) > e.depth) return
      if (this.keys[i] !== e.key) this.replacements++
    }
    this.keys[i] = e.key
    this.actions[i] = e.move
    this.scores[i] = e.score
    this.info[i] = e.depth | (e.q << 8) | (bounds.indexOf(e.bound) << 16) | (e.age << 18)
  }
}
