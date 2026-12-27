import type { Side } from '../engine/types.ts'
import type { Variant } from '../exact/schema.ts'
export const format = 'asalto-general-proof-1'
export const topology = 'cross33-v1'
export const encoding = 'hex-turn-path-v1'
export type Claim =
  | { kind: 'WIN' | 'NON_LOSS'; player: Side }
  | { kind: 'WIN_WITHIN' | 'NO_WIN_WITHIN'; player: Side; horizon: number }
  | { kind: 'DRAW' }
export type Goal = Exclude<Claim, { kind: 'DRAW' }>
export type Scope = { root: string; claim: Claim }
export type Identity = number | string
export type Edge = [action: string, target: number] | number
export type Row = [state: Identity, metric: number | null, proof: 'leaf' | 'table' | number | Edge[]]
export type Certificate = Scope & {
  format: typeof format
  topology: typeof topology
  encoding: typeof encoding
  rules: string
  keys: 'hex' | 'integer'
  symmetry: boolean
  coverage: 'actions' | 'successors'
  table: boolean
  dependencies: Scope[]
  witness: string[] | null
  nodes: Row[]
}
export type Expected = {
  variant?: Variant
  root?: string
  opening?: boolean
  kind?: Claim['kind']
  player?: Side
  horizon?: number
}
export type Failure = 'INVALID' | 'UNSUPPORTED' | 'RESOURCE_LIMIT' | 'INTERRUPTED'
export type Knowledge = Claim | { kind: 'UNKNOWN' }
export const serialize = (p: Certificate) => JSON.stringify(p) + '\n'
export function obligationKey(key: Identity, c: Goal, metric: number | null) {
  return JSON.stringify([key, c.kind, c.player, 'horizon' in c ? metric : null])
}
export const limits = {
  bytes: 16 * 1024 * 1024,
  nodes: 150000,
  edges: 600000,
  generated: 2000000,
  dependencies: 256,
  nesting: 16,
  rank: 1000000,
  horizon: 1000000,
  witness: 100000,
  ms: 60000,
  rssMiB: 640,
}
export type Limits = typeof limits
export type Controls = { limits?: Partial<Limits>; signal?: AbortSignal }
export function measures() {
  return {
    bytes: 0,
    nodes: 0,
    positions: 0,
    edges: 0,
    actions: 0,
    records: 0,
    dependencies: 0,
    boundaries: 0,
    witnessPlies: 0,
    parseMs: 0,
    decodeMs: 0,
    generateMs: 0,
    successorMs: 0,
    dependencyMs: 0,
    rankMs: 0,
    closureMs: 0,
    symmetryMs: 0,
    ms: 0,
    peakKiB: 0,
  }
}
export type Stats = ReturnType<typeof measures>
