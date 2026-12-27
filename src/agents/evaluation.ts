import {
  nodes,
  neighbors,
  jumps,
  house,
  count,
  inspect,
  positionKey,
  type GameState,
  type Rules,
  type Move,
} from '../engine/index.ts'
import { variant, type Outcome } from '../exact/schema.ts'
import type { TablebaseAgent } from './TablebaseAgent.ts'

export const version = 'hen-linear-1'
export const families = [
  'material',
  'house',
  'progress',
  'capture',
  'formation',
  'fox',
  'hen',
  'secure',
  'tempo',
  'phase',
] as const
export type Family = (typeof families)[number]
export const names = [
  'Balance',
  'Hens above nine',
  'Thin flock',
  'House occupants',
  'Forward gains',
  'Nearest vacant targets',
  'Longest capture',
  'Threatened hens',
  'Open jumps on hen turn',
  'Immediate material loss',
  'Loose hens',
  'Fox steps',
  'Fox distance to flock',
  'Fox distance to house',
  'Forward moves',
  'Lateral moves',
  'Locked upper hens',
  'Hen initiative',
  'House in one',
  'Single hen option',
  'Both foxes constrained',
] as const
export const group: Family[] = [
  'material',
  'material',
  'material',
  'house',
  'progress',
  'house',
  'capture',
  'capture',
  'capture',
  'capture',
  'formation',
  'fox',
  'fox',
  'fox',
  'hen',
  'hen',
  'secure',
  'tempo',
  'tempo',
  'hen',
  'fox',
]
export const scale = [1, 11, 1, 9, 60, 30, 4, 6, 3, 1, 6, 12, 8, 8, 12, 10, 6, 1, 1, 1, 1]
export const profiles = ['H1', 'H2', 'H3', 'H4'] as const
export type Profile = (typeof profiles)[number]
export type Phase = 'global' | 'material' | 'progress' | 'blend'
export type Config = {
  profile: Profile
  weights?: readonly number[]
  phase?: Phase
  omit?: Family
  cheap?: boolean
}
export const weights: Record<Profile, readonly number[]> = {
  H1: [-230, 260, 0, 180, 120, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  H2: [-230, 260, 0, 180, 120, 0, -300, -48, -36, -460, -25, 0, 0, 0, 0, 0, 0, 0, 120, 0, 0],
  H3: [-330, 240, 0, 170, 125, -85, -320, -54, -52, -480, -25, -14, 62, 54, 24, 7, 48, 9, 175, -45, 15],
  H4: [
    -345, 265, -75, 185, 158, -104, -370, -60, -60, -540, -32, -12, 70, 80, 30, 6, 62, 12, 220, -68, 12,
  ],
}
const home = nodes.filter((n) => n.house).map((n) => n.id)
function paths(allow: (i: number, j: number) => boolean) {
  return nodes.map(({ id }) => {
    const d = nodes.map(() => 12)
    d[id] = 0
    const q = [id]
    for (const i of q)
      for (const j of neighbors[i])
        if (allow(i, j) && d[j] > d[i] + 1) {
          d[j] = d[i] + 1
          q.push(j)
        }
    return d
  })
}
const walk = paths(() => true)
const gate = walk.map((d) => Math.min(...home.map((j) => d[j])))
const arcs = (side: Rules['sideways']) =>
  neighbors.map((list, i) =>
    list.filter(
      (j) =>
        nodes[j].y < nodes[i].y ||
        (nodes[j].y === nodes[i].y &&
          (side === 'all' ||
            (side === 'entrance' &&
              (((i === 6 || i === 7) && j === i + 1) || ((i === 11 || i === 12) && j === i - 1))))),
    ),
  )
const allowed = { all: arcs('all'), none: arcs('none'), entrance: arcs('entrance') }
const directed = Object.fromEntries(
  Object.entries(allowed).map(([k, a]) => [k, paths((i, j) => a[i].includes(j))]),
) as Record<Rules['sideways'], number[][]>
export function directedDistance(r: Rules, from: number, to: number) {
  return directed[r.sideways][from][to]
}
const bits = nodes.map((n) => n.bit)
const adj = neighbors.map((list) => list.reduce((a, j) => a | bits[j], 0n))
export function locked(h: bigint) {
  return (h & 7n) !== 7n ? 0 : (h & 63n) === 63n ? 6 : 3
}
export function captures(moves: readonly Move[]) {
  let longest = 0,
    victims = 0n,
    paths = 0,
    min = Infinity
  for (const m of moves)
    if (m.captures.length) {
      paths++
      longest = Math.max(longest, m.captures.length)
      min = Math.min(min, m.captures.length)
      for (const id of m.captures) victims |= bits[id]
    }
  return { longest, threatened: count(victims), paths, min: paths ? min : 0 }
}
// Native feature units. This routine has no table or label input.
export function features(
  s: GameState,
  r: Rules,
  moves: readonly Move[],
  detail: Profile = 'H4',
  cheap = false,
) {
  const h = s.hens,
    occupied = h | s.foxes,
    hens: number[] = [],
    foxes: number[] = []
  let progress = 0,
    loose = 0,
    forward = 0,
    lateral = 0,
    steps = 0,
    immediate = 0,
    open = 0,
    access = 0,
    distance = 0,
    houseDistance = 0
  const strategic = detail === 'H3' || detail === 'H4'
  const filled = count(h & house)
  for (const n of nodes) {
    if (h & n.bit) {
      hens.push(n.id)
      progress += 6 - n.y
      if (detail === 'H1') continue
      if (!(adj[n.id] & h)) loose++
      for (const j of allowed[r.sideways][n.id])
        if (!(occupied & bits[j])) {
          if (n.y === nodes[j].y) lateral++
          else forward++
          if (filled === 8 && nodes[j].house && !n.house && s.turn === 'hens') immediate = 1
        }
    } else if (s.foxes & n.bit) foxes.push(n.id)
  }
  const hen = s.turn === 'hens'
  if (detail !== 'H1')
    for (const i of foxes) {
      for (const { over, to } of jumps[i]) if (h & bits[over] && !(occupied & bits[to])) open++
      if (!strategic) continue
      for (const j of neighbors[i]) if (!(occupied & bits[j])) steps++
      let closest = 12
      for (const j of hens) closest = Math.min(closest, walk[i][j])
      distance += closest
      houseDistance += gate[i]
    }
  if (strategic) {
    const d = directed[r.sideways]
    for (const j of home)
      if (!(h & bits[j])) {
        let best = 12
        for (const i of hens) if (!nodes[i].house) best = Math.min(best, d[i][j])
        access += best
      }
  }
  const cap = hen || detail === 'H1' || cheap ? undefined : captures(moves)
  const loss = hen ? 0 : (cap?.longest ?? Number(open > 0))
  const n = hens.length
  return [
    1,
    n - 9,
    1 / Math.max(1, n - 8),
    filled,
    progress,
    access,
    loss,
    cap?.threatened ?? 0,
    hen ? open : 0,
    Number(loss > 0 && n - loss < 9),
    loose,
    open ? 0 : steps,
    distance,
    houseDistance,
    forward,
    lateral,
    locked(h),
    hen ? 1 : -1,
    immediate,
    Number(forward + lateral === 1 && hen),
    Number(!open && steps <= 2),
  ]
}
export function phase(x: readonly number[], mode: Phase) {
  const material = 1 - x[1] / 11,
    progress = x[3] / 9
  return mode === 'global'
    ? 0
    : mode === 'material'
      ? material
      : mode === 'progress'
        ? progress
        : (material + progress) / 2
}
export const slope = [
  0, 0, 0, 0.4, 0.15, 0.65, 0.25, 0, 0, 0, 0, 0, 0.55, 0.5, 0.5, 0.25, 0.3, 1, 0, 0, 0,
]
export const limit = 9000
export class Evaluator {
  readonly config: Readonly<Config>
  readonly w: readonly number[]
  readonly mode: Phase
  constructor(c: Config = { profile: 'H4' }) {
    if (!profiles.includes(c.profile) || (c.omit !== undefined && !families.includes(c.omit)))
      throw Error('Unknown profile or family')
    const w = c.weights ?? weights[c.profile]
    if (
      w.length !== names.length ||
      Array.from(w).some((n) => !Number.isFinite(n) || Math.abs(n) > 5000)
    )
      throw Error('Invalid weights')
    this.config = Object.freeze({ ...c, weights: c.weights && Object.freeze([...w]) })
    this.mode = c.omit === 'phase' ? 'global' : (c.phase ?? (c.profile === 'H4' ? 'blend' : 'global'))
    if (!['global', 'blend', 'progress', 'material'].includes(this.mode)) throw Error('Bad phase')
    this.w = Object.freeze(w.map((n, i) => (group[i] === c.omit ? 0 : n)))
  }
  score(x: readonly number[], parts?: number[]) {
    let score = 0
    const p = phase(x, this.mode)
    for (let i = 0; i < names.length; i++) {
      const contribution = ((this.w[i] * x[i]) / scale[i]) * (1 + p * slope[i])
      if (parts) parts.push(contribution)
      score += contribution
    }
    return Math.max(-limit, Math.min(limit, Math.round(score * 1000) / 1000))
  }
  evaluate(s: GameState, r: Rules, table?: TablebaseAgent, parts?: number[]): Evaluation {
    const { result, moves } = inspect(s, r)
    if (result)
      return exact(
        'terminal',
        result.winner === 'hens' ? 'HEN_WIN' : result.winner === 'foxes' ? 'FOX_WIN' : 'DRAW',
        result.winner === 'draw' ? null : 0,
      )
    const c = table?.query(s, r)
    if (c) return exact('verified', c.outcome, c.dtm)
    if (!variant(r)) return { source: 'unknown', score: 0 }
    const x = features(s, r, moves, this.config.weights ? 'H4' : this.config.profile, this.config.cheap)
    return { source: 'estimate', score: this.score(x, parts) }
  }
  explain(s: GameState, r: Rules, table?: TablebaseAgent) {
    const parts: number[] = []
    const evaluation = this.evaluate(s, r, table, parts)
    const x = parts.length
      ? features(
          s,
          r,
          inspect(s, r).moves,
          this.config.weights ? 'H4' : this.config.profile,
          this.config.cheap,
        )
      : []
    return {
      key: positionKey(s),
      profile: this.config.profile,
      evaluation,
      phase: x.length ? phase(x, this.mode) : null,
      terms: parts.flatMap((points, i) =>
        this.w[i]
          ? [{ feature: names[i], raw: x[i], normalized: x[i] / scale[i], weight: this.w[i], points }]
          : [],
      ),
    }
  }
}
export type Evaluation =
  | { source: 'estimate' | 'unknown'; score: number }
  | { source: 'verified' | 'terminal'; score: number; outcome: Outcome; dtm: number | null }
export function exact(
  source: 'terminal' | 'verified',
  outcome: Outcome,
  dtm: number | null,
): Evaluation {
  return {
    source,
    outcome,
    dtm,
    score:
      outcome === 'DRAW' ? 0 : (outcome === 'HEN_WIN' ? 1 : -1) * (100000 - Math.min(50000, dtm ?? 0)),
  }
}
