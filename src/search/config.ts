import type { Verified } from '../exact/check.ts'
import type { Move } from '../engine/index.ts'
import { models, type Model, type Bound } from './model.ts'
export const version = 'asalto-search-1'
export const orders = ['engine', 'random', 'tactical', ...models, 'tt', 'pv', 'combined'] as const
export const extensions = ['none', 'captures', 'forced', 'unstable'] as const
export type Settings = {
  depth: number
  nodes: number
  timeMs: number
  iterative: boolean
  capacity: number
  cache: 'typed' | 'map'
  symmetry: boolean
  rootSymmetry: boolean
  leaf: Model
  order: (typeof orders)[number]
  orderingModel: Model
  killers: boolean
  history: boolean
  extension: (typeof extensions)[number]
  extra: number
  qNodes: number
  seed: number
  seeded: boolean
  fullRoot: boolean
}
export const defaults: Settings = {
  depth: 4,
  nodes: 100000,
  timeMs: 0,
  iterative: true,
  capacity: 10000,
  cache: 'typed',
  symmetry: true,
  rootSymmetry: true,
  leaf: 'H4',
  order: 'combined',
  orderingModel: 'H4',
  killers: true,
  history: true,
  extension: 'none',
  extra: 2,
  qNodes: 50000,
  seed: 42,
  seeded: false,
  fullRoot: false,
}
export type Options = Partial<Settings> & {
  tuning?: {
    packed?: boolean
    staged?: boolean
    pvs?: boolean
    aspiration?: number
    buckets?: boolean
    group?: boolean
    prioritize?: (s: import('../engine/index.ts').GameState, move: Move, ply: number) => number
    extend?: (s: import('../engine/index.ts').GameState) => boolean
    recent?: readonly string[]
    tableMaterialCeiling?: number
    evaluate?: (s: import('../engine/index.ts').GameState, m: readonly Move[]) => number
  }
  // Explicit projection of verified D facts under the repetition transfer theorem.
  transfer?: import('../integration/evidence.ts').Probe
  regional?: import('../integration/evidence.ts').Probe
  table?: Verified
  signal?: AbortSignal
  window?: [number, number]
  progress?: (i: Iteration) => void
}
export function settings(options: Options) {
  const c = { ...defaults }
  for (const name of Object.keys(defaults) as (keyof Settings)[]) {
    const value = options[name]
    if (value !== undefined) Object.assign(c, { [name]: value })
    if (typeof c[name] !== typeof defaults[name]) throw Error('Invalid ' + name)
  }
  for (const [key, limit] of Object.entries({
    depth: 128,
    nodes: 1e9,
    timeMs: 3600000,
    capacity: 1e6,
    extra: 16,
    qNodes: 1e9,
    seed: 0xffffffff,
  })) {
    const n = c[key as keyof Settings] as number
    if (!Number.isInteger(n) || n < 0 || n > limit) throw RangeError('Bad ' + key)
  }
  if (
    c.depth < 1 ||
    !models.includes(c.leaf) ||
    !models.includes(c.orderingModel) ||
    !orders.includes(c.order) ||
    !extensions.includes(c.extension) ||
    !['map', 'typed'].includes(c.cache)
  )
    throw Error('Bad search configuration')
  if (options.window && (!(options.window[0] < options.window[1]) || c.fullRoot))
    throw Error('Bad window')
  return c
}
export function counters() {
  return {
    nodes: 0,
    expanded: 0,
    terminal: 0,
    leaves: 0,
    qNodes: 0,
    generated: 0,
    transitions: 0,
    maxPly: 0,
    ttProbes: 0,
    hits: 0,
    compatible: 0,
    ttCuts: 0,
    hints: 0,
    collisions: 0,
    replacements: 0,
    reflected: 0,
    merged: 0,
    cutoffs: 0,
    firstCuts: 0,
    cutIndex: 0,
    forced: 0,
    orderingMs: 0,
    orderingScores: 0,
    staticCalls: 0,
    repeats: 0,
    otherDepth: 0,
    reversible: 0,
    tableProbes: 0,
    tableHits: 0,
    tableByPly: [] as number[],
    firstWin: 0,
    firstTableWin: 0,
  }
}
export type Stats = ReturnType<typeof counters>
export type End = 'terminal' | 'verified' | 'horizon' | 'cache' | 'unresolved'
export type Line = { score: number; pv: Move[]; end: End }
export type Action = Line & {
  move: Move
  bound: Bound
  nodes: number
  expanded: number
  hits: number
  tableHits: number
  mirror?: boolean
  verified?: string
}
export type Iteration = Line & {
  bound: Bound
  depth: number
  actions: Action[]
  work: Stats
  ms: number
}
export type Reason =
  | 'depth'
  | 'time'
  | 'nodes'
  | 'qNodes'
  | 'cancelled'
  | 'terminal'
  | 'verified'
  | 'unsupported'
