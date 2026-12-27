import { mask, nodes } from './board.ts'
import type { GameState, Move } from './types.ts'
import { positionKey } from './state.ts'
// Internal only. The caller must pass the exact action generated for this state.
export function advanceGenerated(state: GameState, move: Move): GameState {
  const flip = nodes[move.from].bit ^ nodes[move.path.at(-1)!].bit
  const next: GameState =
    state.turn === 'hens'
      ? { hens: state.hens ^ flip, foxes: state.foxes, turn: 'foxes' }
      : { hens: state.hens & ~mask(move.captures), foxes: state.foxes ^ flip, turn: 'hens' }
  if (!state.visits) return next
  const key = positionKey(next)
  const visits = { ...state.visits }
  visits[key] = (visits[key] ?? 0) + 1
  return { ...next, visits }
}
