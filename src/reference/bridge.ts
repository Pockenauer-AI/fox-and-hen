// Encoding adapter only. The oracle itself never handles bitboards or production keys.
import type { GameState, Move, Position, Side } from '../engine/types.ts'
import { ids, type Board, type Cell } from './engine.ts'

function cells(p: Position): Cell[] {
  const h = p.hens.toString(2).padStart(33, '0'),
    f = p.foxes.toString(2).padStart(33, '0')
  return ids.map((i) => (h[32 - i] === '1' ? 'H' : f[32 - i] === '1' ? 'F' : '.'))
}
export function convert(p: GameState): Board {
  if (!p.visits) return { cells: cells(p), turn: p.turn }
  const history = new Map<string, number>()
  for (const [key, n] of Object.entries(p.visits)) {
    const [h, f, t] = key.split('.')
    const board = cells({ hens: BigInt('0x' + h), foxes: BigInt('0x' + f), turn: t as Side })
    history.set(board.join('') + t, n)
  }
  return { cells: cells(p), turn: p.turn, history }
}
export function action(m: Move) {
  return [m.from, ...m.path].join('>') + '|' + m.captures.join(',')
}
