import { house, count } from '../src/engine/board.ts'
import { inspect, positionKey, type GameState, type Move } from '../src/engine/index.ts'
import { descend, placement, repetition } from '../src/engine/repetition.ts'
import { board, generate, raw, successor } from '../src/perf/moves.ts'

// Only Standard R or Classic D. An OR node needs a witness, an AND node
// needs every legal defense. Never use a score or a transposition as a proof.
export function foxWin(s: GameState, moves: readonly Move[], until: number) {
  if (s.turn !== 'foxes') return
  const start = raw(placement(s))
  const path: number[] = []
  const expired = Symbol()
  let left = 30000
  function wins(k: number, remaining: number): boolean {
    if (--left < 0 || performance.now() >= until) throw expired
    const options: Move[] = []
    const end = generate(k, 'D', options)
    if (end) return end.winner === 'foxes'
    if (!remaining) return false
    if (s.visits) {
      let n = s.visits[positionKey(board(k))] ?? 0
      for (const prior of path) if (k === prior) n++
      if (n >= 2) return false
    }
    const fox = remaining % 2 === 1
    path.push(k)
    try {
      for (const m of options) {
        if (wins(successor(k, m), remaining - 1) === fox) return fox
      }
      return !fox
    } finally {
      path.pop()
    }
  }
  try {
    for (const upper of [3, 5, 7])
      for (const move of moves)
        if (wins(successor(start, move), upper - 1)) return { move, upper }
  } catch (e) {
    if (e !== expired) throw e
  }
}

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
