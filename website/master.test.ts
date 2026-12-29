import { describe, expect, it } from 'vitest'
import { inspect, deserializeState, positionKey, createInitialState, type GameState } from '../src/engine/index.ts'
import { repetition as R, searchTransition, descend, relevant } from '../src/engine/repetition.ts'
import { code } from '../src/exact/schema.ts'
import { convert } from '../src/reference/bridge.ts'
import { analyze, apply } from '../src/reference/engine.ts'
import { foxWin } from './tactics.ts'
import { memoValue } from './h8.ts'
import { frontier as old } from './frontier.ts'
import { frontier, urls } from './fullFrontier.ts'
import { coverage } from './fullCoverage.ts'

const fresh = (k: string) => deserializeState(k + '|' + k + ':1')
function forced(b: ReturnType<typeof convert>, n: number): boolean {
  const { result, moves } = analyze(b, R)
  if (result) return result.winner === 'foxes'
  if (n <= 0) return false
  const children = moves.map((m) => () => forced(apply(b, m, R), n - 1))
  return b.turn === 'foxes' ? children.some((f) => f()) : children.every((f) => f())
}
describe('Master tactics', () => {
  it('uses the second fox and covers both replies to a henhouse threat', () => {
    const s = fresh('3433f.2400.foxes')
    const { moves } = inspect(s, R)
    const p = foxWin(s, moves, Infinity)!
    expect(code(p.move)).toBe('13>15|14')
    expect(p.upper).toBe(3)
    const after = apply(convert(s), p.move, R)
    const responses = analyze(after, R).moves.map((m) => {
      const b = apply(after, m, R)
      const win = analyze(b, R).moves.find((a) => analyze(apply(b, a, R), R).result?.winner === 'foxes')!
      return [code(m), code(win)]
    })
    expect(responses.sort()).toEqual([['17>18|', '15>17>19|16,18'], ['8>7|', '10>8>6|9,7']])
    for (const m of moves.filter((m) => m !== p.move)) {
      const b = apply(convert(s), m, R)
      expect(analyze(b, R).moves.some((a) => analyze(apply(b, a, R), R).result?.winner === 'hens')).toBe(true)
    }
  })
  it('proves a quiet preparation against every defense, including a change of fox', () => {
    const s = fresh('8a01307.4000400.foxes')
    const { moves } = inspect(s, R)
    const p = foxWin(s, moves, Infinity)!
    expect(code(p.move)).toBe('10>4|')
    expect(p.upper).toBe(3)
    const child = apply(convert(s), p.move, R)
    expect(forced(child, 2)).toBe(true)
    const replies = analyze(child, R).moves.map((m) => apply(child, m, R))
    expect(replies.length).toBeGreaterThan(1)
    for (const b of replies) {
      expect(analyze(b, R).moves.some((m) => m.captures.length > 0)).toBe(true)
    }
    expect(foxWin(s, moves, 0)).toBeUndefined()
  })
  it('prefers the shorter complete capture that wins against every reply', () => {
    const s = fresh('a1a13f.400080.foxes')
    const { moves } = inspect(s, R)
    const greedy = moves.find((m) => m.captures.length === 2)!
    expect(code(greedy)).toBe('22>20>6|21,13')
    const p = foxWin(s, moves, Infinity)!
    expect(code(p.move)).toBe('7>9|8')
    expect(p.upper).toBe(7)
    expect(forced(apply(convert(s), p.move, R), 6)).toBe(true)
    expect(forced(apply(convert(s), greedy, R), 6)).toBe(false)
  })
  it('rejects a third occurrence on a required edge and preserves the whole input history', () => {
    const s = fresh('8a01307.4000400.foxes')
    const m = inspect(s, R).moves[0]
    const b = descend(s, m)
    const hostile = { ...s, visits: { ...s.visits, [positionKey(b)]: 2 } }
    expect(inspect(descend(hostile, m), R).result?.reason).toBe('threefold')
    expect(foxWin(hostile, [m], Infinity)).toBeUndefined()
    expect(foxWin(s, [m], Infinity)?.upper).toBe(3)
  })
  it('checks material before threefold and stops a chain on the eighth hen', () => {
    const s = fresh('14030030e.40020.foxes')
    const p = foxWin(s, inspect(s, R).moves, Infinity)!
    const b = descend(s, p.move)
    const c = descend(b, inspect(b, R).moves[0])
    const m = inspect(c, R).moves.find((x) => x.captures.length)!
    const k = positionKey(descend(c, m))
    const h = { ...c, visits: { ...c.visits, [k]: 2 } }
    expect(inspect(descend(h, m), R).result?.winner).toBe('foxes')
    expect(foxWin(h, [m], Infinity)?.move).toEqual(m)
  })
})
describe('Request-local acceleration', () => {
  it('uses general filtering for hypothetical reachable lower layers', () => {
    const s = createInitialState(R)
    const first = descend(s, inspect(s, R).moves[0])
    const other = { ...s, visits: { ...s.visits, [positionKey(first)]: 2 } }
    for (const root of [s, relevant(other)]) {
      const advance = searchTransition(root)
      let b = root
      for (let i = 0; i < 80; i++) {
        const { moves } = inspect(b, R)
        if (!moves.length) break
        for (const m of moves) expect(advance(b, m)).toEqual(descend(b, m))
        b = descend(b, moves[(i * 13 + 1) % moves.length])
      }
    }
  })
  it('distinguishes all H8V history features and side to move', () => {
    let calls = 0
    const leaf = memoValue(() => ++calls)
    const a = createInitialState(R), b = { ...a, turn: 'foxes' as const }
    for (const s of [a, b]) {
      const key = positionKey(s)
      const other = positionKey(descend(a, inspect(a, R).moves[0]))
      for (const visits of [{ [key]: 1 }, { [key]: 2 }, { [key]: 1, [other]: 1 }, { [key]: 1, [other]: 2 }]) {
        const x: GameState = { ...s, visits }
        const m = inspect(x, R).moves
        const n = calls
        expect(leaf(x, m)).toBe(n + 1)
        expect(leaf(x, m)).toBe(n + 1)
      }
    }
    expect(calls).toBe(8)
  })
  it('keeps W10 intact with nonoverlapping extra formations', () => {
    expect(frontier.packs.slice(0, old.packs.length)).toEqual(old.packs)
    expect(frontier.packs.length).toBe(66)
    expect(urls.length).toBe(frontier.packs.length)
    const groups = frontier.packs.flatMap((p) => p.groups)
    expect(new Set(groups).size).toBe(groups.length)
    expect(frontier.packs.slice(59).reduce((z,p) => z+p.raw,0) + 335327020).toBe(coverage.raw)
  })
})
