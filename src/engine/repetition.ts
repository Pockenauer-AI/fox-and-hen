import { count, nodes } from './board.ts'
import { positionKey } from './state.ts'
import { advanceGenerated } from './transition.ts'
import type { GameState, Move, Position } from './types.ts'
import { rules, type Variant } from '../exact/schema.ts'

// R is a playing rule, never a variant accepted by the D evidence loaders.
export type PlayVariant = Variant | 'R'
export const repetition = Object.freeze({ ...rules('D'), threefold: true })
export const playRules = (v: PlayVariant) => (v === 'R' ? repetition : rules(v))
export const placement = ({ hens, foxes, turn }: Position): Position => ({ hens, foxes, turn })

function potential(h: bigint) {
  let sum = 0
  for (const n of nodes) if (h & n.bit) sum += n.y
  return sum
}

// Neither material nor sum of hen ranks can increase. Keep even hypothetical
// future counts from supplied contexts unless impossibility follows from this.
export function relevant(s: GameState): GameState {
  if (!s.visits) return s
  const n = count(s.hens),
    p = potential(s.hens)
  const visits: Record<string, number> = {}
  for (const [k, v] of Object.entries(s.visits)) {
    const h = BigInt('0x' + k.slice(0, k.indexOf('.')))
    if (count(h) <= n && potential(h) <= p) visits[k] = v
  }
  return { ...s, visits }
}
export function descend(s: GameState, m: Move) {
  const b = advanceGenerated(s, m)
  if (
    !b.visits ||
    (!m.captures.length && (s.turn === 'foxes' || nodes[m.from].y === nodes[m.path[0]].y))
  )
    return b
  return relevant(b)
}

// For a search rooted at an already compressed, single material/potential
// layer, every irreversible step makes the entire previous layer unreachable.
// Check the precondition once. Imported hypothetical histories may include
// other reachable layers, in which case every step needs the general filter.
export function searchTransition(root: GameState): typeof descend {
  if (!root.visits) return descend
  const n = count(root.hens), p = potential(root.hens)
  for (const k of Object.keys(root.visits)) {
    const h = BigInt('0x' + k.slice(0, k.indexOf('.')))
    if (count(h) !== n || potential(h) !== p) return descend
  }
  return (s, m) => {
    if (!m.captures.length && (s.turn === 'foxes' || nodes[m.from].y === nodes[m.path[0]].y))
      return advanceGenerated(s, m)
    const b = advanceGenerated(placement(s), m)
    return { ...b, visits: { [positionKey(b)]: 1 } }
  }
}
// A strict D rank descent does not revisit the root or any subsequent vertex.
// A D draw transfers even with prior doubles. Always check terminals first.
export function rankTransfers(s: GameState) {
  if (!s.visits) return true
  const here = positionKey(s)
  return s.visits[here] < 3 && Object.entries(s.visits).every(([k, n]) => n === 1 || k === here)
}
