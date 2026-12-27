import { applyMove, type GameState, type Move, type Rules } from '../engine/index.ts'

interface Entry {
  state: GameState
  move?: Move
}
export interface History {
  entries: Entry[]
  index: number
}
export const begin = (state: GameState): History => ({
  entries: [{ state: structuredClone(state) }],
  index: 0,
})
export function seek(h: History, index: number): History {
  return { ...h, index: Math.max(0, Math.min(index, h.entries.length - 1)) }
}
export function push(h: History, move: Move, rules: Rules) {
  const state = applyMove(h.entries[h.index].state, move, rules)
  return {
    entries: [...h.entries.slice(0, h.index + 1), { state, move: structuredClone(move) }],
    index: h.index + 1,
  }
}
