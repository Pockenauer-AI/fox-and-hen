import { count, house, jumps, neighbors, nodes } from './board.ts'
import { advanceGenerated } from './transition.ts'
import { positionKey } from './state.ts'
import {
  checkRules,
  defaultRules,
  type GameResult,
  type GameState,
  type Move,
  type Rules,
} from './types.ts'

function henCanStep(from: number, to: number, rules: Rules) {
  const a = nodes[from],
    b = nodes[to]
  if (a.y !== b.y) return b.y < a.y
  return (
    rules.sideways === 'all' ||
    (rules.sideways === 'entrance' && a.y === 2 && !a.house && Math.abs(b.x - 3) < Math.abs(a.x - 3))
  )
}

function captureMoves(state: GameState, rules: Rules, remaining: number) {
  const moves: Move[] = []
  for (const start of nodes) {
    if (!(state.foxes & start.bit)) continue
    // The moving fox vacates each node. Only the stationary fox blocks landings.
    const other = state.foxes ^ start.bit
    function visit(id: number, hens: bigint, path: number[], captures: number[]) {
      let extended = false
      if (remaining - captures.length >= 9) {
        for (const { over, to } of jumps[id]) {
          if (!(hens & nodes[over].bit) || (other | hens) & nodes[to].bit) continue
          extended = true
          visit(to, hens ^ nodes[over].bit, [...path, to], [...captures, over])
        }
      }
      if (path.length && (!extended || !rules.mandatoryContinuation))
        moves.push({ from: start.id, path, captures })
    }
    visit(start.id, state.hens, [], [])
  }
  return moves
}

export function inspect(state: GameState, rules = defaultRules): { result: GameResult; moves: Move[] } {
  checkRules(rules)
  if (
    rules.threefold !== !!state.visits ||
    (state.visits && !Object.prototype.propertyIsEnumerable.call(state.visits, positionKey(state)))
  )
    throw new Error('Repetition history must match the rules')
  const remaining = count(state.hens)
  if (remaining < 9) return { result: { winner: 'foxes', reason: 'too-few-hens' }, moves: [] }
  if ((state.hens & house) === house)
    return { result: { winner: 'hens', reason: 'henhouse' }, moves: [] }

  const hensPlay = state.turn === 'hens'
  const moves = hensPlay ? [] : captureMoves(state, rules, remaining)
  if (!moves.length || !rules.mandatoryCapture) {
    const occupied = state.hens | state.foxes
    for (const { id, bit } of nodes) {
      if (!(state[state.turn] & bit)) continue
      for (const to of neighbors[id]) {
        if (occupied & nodes[to].bit) continue
        if (!hensPlay || henCanStep(id, to, rules)) moves.push({ from: id, path: [to], captures: [] })
      }
    }
  }
  if (!moves.length)
    return {
      moves,
      result: hensPlay
        ? { winner: 'foxes', reason: 'hens-blocked' }
        : { winner: 'hens', reason: 'foxes-blocked' },
    }
  if (state.visits && state.visits[positionKey(state)] >= 3)
    return { result: { winner: 'draw', reason: 'threefold' }, moves: [] }
  return { moves, result: null }
}

export function getLegalMoves(state: GameState, rules = defaultRules) {
  return inspect(state, rules).moves
}
export function getGameResult(state: GameState, rules = defaultRules) {
  return inspect(state, rules).result
}
function sameList(a: readonly number[], b: readonly number[]) {
  return Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i])
}
function matchMove(state: GameState, move: Move, rules: Rules) {
  return getLegalMoves(state, rules).find(
    (m) => m.from === move?.from && sameList(m.path, move.path) && sameList(m.captures, move.captures),
  )
}

export function isLegalMove(state: GameState, move: Move, rules = defaultRules) {
  return !!matchMove(state, move, rules)
}

export function applyMove(state: GameState, input: Move, rules = defaultRules): GameState {
  // Use only the engine's own arrays and fields after matching the caller's action.
  const move = matchMove(state, input, rules)
  if (!move) throw new Error('Illegal move')
  return advanceGenerated(state,move)
}
