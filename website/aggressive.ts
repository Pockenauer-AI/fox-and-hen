import {
  count,
  house,
  inspect,
  jumps,
  neighbors,
  nodes,
  positionKey,
  type GameState,
  type Move,
  type Rules,
  type Side,
} from '../src/engine/index.ts'
import { patterns } from './plans.ts'
import { descend } from '../src/engine/repetition.ts'
import { code, win, type Outcome } from '../src/exact/schema.ts'
import { evaluator, estimate } from '../src/search/model.ts'
import type { Decision, Line } from './protocol.ts'

type Fact = (s: GameState) => { label: Outcome; dtm: number | null } | undefined
const classical = evaluator('H4')
export const utility = (side: Side, winner: Side | 'draw') => (winner === side ? 1 : -1)
const logistic = (x: number) => 1 / (1 + Math.exp(-x))

// Opportunities to bring a second hen to a vacancy, prepare a forced release,
// or restrict BOTH foxes. Count access from legal directions only.
export function pressure(s: GameState) {
  const occ = s.hens | s.foxes
  let routes = 0,
    mobility = 0,
    active = 0,
    corridor = 0
  for (const n of nodes) {
    if (s.foxes & n.bit) {
      const steps = neighbors[n.id].filter((i) => !(occ & nodes[i].bit)).length
      mobility += steps
      active = Math.max(active, steps)
      if (n.house && !steps && count(s.hens) >= 12) {
        for (const j of jumps[n.id]) {
          if (!(s.hens & nodes[j.over].bit)) continue
          if (!(occ & nodes[j.to].bit)) corridor += 2
          else if (
            s.hens & nodes[j.to].bit &&
            neighbors[j.to].some((i) => !(occ & nodes[i].bit) && nodes[i].y <= nodes[j.to].y)
          )
            corridor++
        }
      }
    } else if (n.house && !(s.hens & n.bit)) {
      routes += Math.min(
        2,
        neighbors[n.id].filter((i) => nodes[i].y >= n.y && !nodes[i].house && nodes[i].bit & s.hens)
          .length,
      )
    }
  }
  return (
    0.13 * routes -
    0.055 * mobility -
    0.075 * active +
    0.28 * count(s.hens & house) +
    0.29 * Math.min(corridor, 3) -
    0.38 * count(s.foxes & house)
  )
}

// A bounded tree from the computer's perspective. No sign changes. The
// opponent mixture combines accurate resistance and fallible replies weighted
// by shallow tactical appeal. These estimates are never table labels.
export function attack(
  s: GameState,
  r: Rules,
  moves: readonly Move[],
  children: readonly GameState[],
  fact: Fact,
  baseline: Decision,
  deadline: number,
  recent: readonly string[],
  solved: boolean,
) {
  const side = s.turn,
    sign = side === 'hens' ? 1 : -1
  const lines = new Map(baseline.lines.map((x) => [code(x.move), x]))
  const old = code(baseline.move!)
  const tactical = (line?: Line) => sign * (line?.score ?? 0)
  if (tactical(lines.get(old)) > 500000 || baseline.outcome === win(side)) return baseline
  const terminal = (b: GameState) => inspect(b, r).result?.winner
  const revisit = (b: GameState) => !!s.visits?.[positionKey(b)] || recent.includes(positionKey(b))
  const idea =
    !solved && side === 'hens' && count(s.hens) >= 12
      ? patterns[Number(s.hens & 8191n) + 8192 * Number(s.foxes & 8191n)]
      : undefined
  const expired = Symbol()
  let budget = solved ? 12000 : 1600
  function chance(b: GameState, depth: number): number {
    if (--budget < 0 || performance.now() > deadline) throw expired
    const a = inspect(b, r)
    if (a.result) return (1 + utility(side, a.result.winner)) / 2
    const f = fact(b)
    if (f?.label === win(side)) return 1
    if (!depth) {
      if (f) return f.label === 'DRAW' ? 0.06 : 0
      const value = estimate(classical, b, r, a.moves) / 140
      return logistic(sign * (value + pressure(b) - 1))
    }
    const ours = b.turn === side
    let best = ours ? 0 : 1,
      total = 0,
      weights = 0
    for (const m of a.moves) {
      const y = descend(b, m)
      if (!ours && terminal(y) === b.turn) return 0
      const v = chance(y, depth - 1)
      if (ours) {
        best = Math.max(best, v)
        if (best === 1) return best
      } else {
        best = Math.min(best, v)
        const weight = Math.exp(-1.35 * v + 0.32 * m.captures.length)
        total += weight * v
        weights += weight
      }
    }
    return ours ? best : 0.48 * best + (0.52 * total) / weights
  }
  let pick = baseline
  for (const depth of solved ? [1, 3, 5] : [1]) {
    let high = -Infinity
    let next = baseline
    try {
      for (const [i, m] of moves.entries()) {
        const b = children[i],
          k = code(m),
          line = lines.get(k),
          score = tactical(line)
        if (terminal(b)) continue
        const f = fact(b)
        const losing = score < -500000 || (!!f && f.label !== 'DRAW' && f.label !== win(side))
        const p = chance(b, depth)
        const risk =
          (baseline.outcome === 'DRAW' || baseline.assurance === 'safe') && (losing || !f)
        if (risk) {
          // A drawn position merits this risk only for a substantial, checked
          // opportunity. Never rely on an immediate, obvious missed victory.
          const replies = inspect(b, r).moves
          if (!replies.length || (f?.dtm != null && f.dtm <= 3)) continue
          const mistakes = replies.filter((reply) => {
            const after = descend(b, reply)
            const w = terminal(after)
            return w ? w === side : fact(after)?.label === win(side)
          })
          if (mistakes.length * 3 < replies.length || p < 0.12) continue
        }
        if (!p) continue
        const repeated = revisit(b)
        const robust = losing ? 0 : f?.label === 'DRAW' ? 0.08 : logistic(score / 135)
        let value = solved ? p : 0.87 * robust + 0.13 * p
        // Require practical compensation for a verified concession. For
        // hostile R histories an unavailable decisive fact stays unavailable.
        if (risk) value -= 0.025
        if (!solved) {
          if (losing && tactical(lines.get(old)) > -500000 && p < 0.16) continue
          if (!losing && k === idea && p > 0.04) value += 0.48
          if (k === old) value += 0.025
        }
        if (repeated) value *= 0.7
        if (value <= 0 || value < high || (value === high && k !== old)) continue
        high = value
        next =
          k === old
            ? baseline
            : {
                engine: baseline.engine,
                assurance: 'estimate',
                move: m,
                pv: [m],
                lines: [{ move: m, pv: [m] }],
                source: baseline.source,
                limited: baseline.limited,
                historyLimited: baseline.historyLimited,
                visits: baseline.visits,
                depth: baseline.depth,
                hits: baseline.hits,
                elapsed: baseline.elapsed,
                risk: risk ? 'Intentional practical risk' : undefined,
              }
      }
      pick = next
    } catch (e) {
      if (e !== expired) throw e
      break
    }
  }
  return pick
}
