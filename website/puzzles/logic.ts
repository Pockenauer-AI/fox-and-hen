import { applyMove, inspect, type GameState, type Move } from '../../src/engine/index.ts'
import { win, type Outcome } from '../../src/exact/schema.ts'
import { raw } from '../../src/perf/moves.ts'
export const kinds = [
  'winningMove',
  'onlyWin',
  'winIn',
  'saveDraw',
  'onlySafe',
  'multiPath',
  'henAttack',
  'convertWin',
] as const
export const grades = ['beginner', 'intermediate', 'advancedPuzzle', 'expert'] as const
export type Kind = (typeof kinds)[number]
export type Puzzle = { s: string; k: Kind; g: number; d: number | null }
type Value = { label: Outcome; dtm: number | null }
export type Lookup = (id: number) => Value | undefined
export function distance(k: Kind) {
  return k === 'winIn' || k === 'convertWin'
}
export function position(s: GameState, lookup: Lookup): Value {
  const end = inspect(s).result
  if (end && end.winner !== 'draw') return { label: win(end.winner), dtm: 0 }
  const v = lookup(raw(s))
  if (!v) throw Error('Missing D value')
  return v
}
export function choices(s: GameState, k: Kind, lookup: Lookup) {
  const root = position(s, lookup)
  const goal = k === 'saveDraw' || k === 'onlySafe' ? 'DRAW' : win(s.turn)
  if (root.label !== goal) throw Error('Wrong objective')
  const all = inspect(s).moves.map((move) => {
    const child = applyMove(s, move)
    const { label, dtm } = position(child, lookup)
    const preserves = label === goal
    const correct =
      preserves &&
      (!distance(k) || (dtm !== null && dtm + 1 === root.dtm)) &&
      (k !== 'multiPath' || move.path.length > 1)
    return { move, child, label, dtm, preserves, correct }
  })
  const n = all.filter((a) => a.correct).length
  if (!n || ((k === 'onlySafe' || k === 'onlyWin') && n !== 1)) throw Error('No supported solution')
  return all
}
export function defenses(s: GameState, lookup: Lookup): Move[] {
  const parent = position(s, lookup)
  if (parent.dtm === null || parent.label === win(s.turn)) throw Error('Not a defense')
  const options = inspect(s).moves.filter((m) => {
    const v = position(applyMove(s, m), lookup)
    return v.label === parent.label && v.dtm !== null && v.dtm + 1 === parent.dtm
  })
  if (!options.length) throw Error('Missing defense')
  return options
}
