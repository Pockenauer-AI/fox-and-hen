import type { Move, Rules, Side } from '../engine/types.ts'

export const ids = { D: 'v1/all/1/1/0', F: 'v1/none/1/1/0', E: 'v1/entrance/1/1/0' } as const
export type Variant = keyof typeof ids
export function variant(r: Rules): Variant | undefined {
  if (!r.mandatoryCapture || !r.mandatoryContinuation || r.threefold) return
  return ({ all: 'D', none: 'F', entrance: 'E' } as const)[r.sideways]
}
export function rules(v: Variant): Rules {
  if (!Object.hasOwn(ids, v)) throw Error('Unsupported variant')
  return {
    sideways: ({ D: 'all', F: 'none', E: 'entrance' } as const)[v],
    mandatoryCapture: true,
    mandatoryContinuation: true,
    threefold: false,
  }
}
export type Outcome = 'HEN_WIN' | 'FOX_WIN' | 'DRAW'
export type Value = Outcome | 'UNKNOWN'
export type Score = { outcome: Value; dtm: number | null }
export const win = (side: Side) => (side === 'hens' ? 'HEN_WIN' : 'FOX_WIN')
export function code(m: Move, mirror?: readonly number[]) {
  const id = (i: number) => (mirror ? mirror[i] : i)
  return [m.from, ...m.path].map(id).join('>') + '|' + m.captures.map(id).join(',')
}
export function header(v: Variant, compact = false, higher = false) {
  return {
    format: compact ? 'asalto-table-1' : 'asalto-proof-1',
    rules: ids[v],
    topology: 'cross33-v1',
    encoding: 'hex-turn-path-v1',
    domain: higher
      ? { hens: 9, phi: 19, states: 139104, orbits: 69672 }
      : { hens: 9, phi: 18, states: 19320, orbits: 9708 },
    boundary: higher ? 'terminal-or-lower' : 'terminal-only',
    distance: 'optimal-plies',
    dependencies: higher ? [{ domain: 'h9-phi18', rules: ids[v] }] : [],
  }
}
export type Edge = [action: string, successor: string]
export interface Claim {
  key: string
  outcome: Outcome
  rank: number | null
  dtm: number | null
  reason: string | null
  choice: string | null
}
export type ProofRow = Claim & { edges: Edge[] }
export type TableRow = [key: string, outcome: Outcome, dtm: number | null, choice: string | null]
export interface Certificate {
  header: ReturnType<typeof header>
  entries: ProofRow[]
  exits: Claim[]
}
export interface TableFile {
  header: ReturnType<typeof header>
  entries: TableRow[]
}
export function format(file: Certificate | TableFile) {
  const lines = (a: unknown[]) => '[\n' + a.map((x) => JSON.stringify(x)).join(',\n') + '\n]'
  return (
    '{"header":' +
    JSON.stringify(file.header) +
    ',\n"entries":' +
    lines(file.entries) +
    ('exits' in file ? ',\n"exits":' + lines(file.exits) : '') +
    '}\n'
  )
}
