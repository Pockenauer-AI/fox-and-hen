import { house, count } from '../src/engine/board.ts'
import { inspect, type GameState, type Move } from '../src/engine/index.ts'
import { descend, repetition } from '../src/engine/repetition.ts'

// One complete action per ply. A capture chain must be answered at its
// landing position. A timeout, a draw, or even one unverified reply fails.
export function houseWin(
  root: GameState,
  moves: readonly Move[],
  children: readonly GameState[],
  until: number,
): Move | undefined {
  if (root.turn !== 'hens' || !(root.foxes & house) || count(root.hens & house) < 7) return
  let left = 4096
  candidate: for (const [i, child] of children.entries()) {
    if (performance.now() >= until) return
    const reply = inspect(child, repetition)
    if (reply.result || !reply.moves.length) continue
    for (const fox of reply.moves) {
      const after = descend(child, fox)
      const answer = inspect(after, repetition)
      if (answer.result) continue candidate
      let won = false
      for (const hen of answer.moves) {
        if (--left < 0 || performance.now() >= until) return
        if (inspect(descend(after, hen), repetition).result?.winner === 'hens') {
          won = true
          break
        }
      }
      if (!won) continue candidate
    }
    return moves[i]
  }
}
