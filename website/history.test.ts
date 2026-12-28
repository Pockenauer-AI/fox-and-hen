import { describe, it, expect } from 'vitest'
import {
  applyMove,
  inspect,
  positionKey,
  startPosition,
  mirrorState,
  deserializeState,
  serializeState,
  type GameState,
} from '../src/engine/index.ts'
import { repetition as R, relevant, placement } from '../src/engine/repetition.ts'
import { convert } from '../src/reference/bridge.ts'
import { analyze, replay, type Board } from '../src/reference/engine.ts'
import { code } from '../src/exact/schema.ts'
import { search } from '../src/search/search.ts'
import { at, initial, fresh, play, pack, unpack, shared, share, step, outcome } from './session.ts'
import { start, join, transition, view } from '../rooms/game.ts'
import { lessons } from './lessons.ts'
import { houseWin } from './tactics.ts'
import { decide } from './engine.ts'
const loop = ['6>7|', '3>0|', '7>6|', '0>3|']
const sequence = ['13>6|', '8>3|', ...loop, ...loop]
function game(n: number) {
  let g = fresh({ ...initial.defaults, mode: 'local' })
  for (const a of sequence.slice(0, n))
    g = play(g, inspect(at(g.history), R).moves.find((m) => code(m) === a)!)
  return g
}
describe('Henhouse decisions', () => {
  it('keeps the owner position and both turns as unproven controls', () => {
    for (const turn of ['hens', 'foxes']) {
      const s = startPosition(deserializeState('4c082fbd.800002.' + turn), R)
      const { moves } = inspect(s, R)
      expect(moves).toHaveLength(turn === 'hens' ? 12 : 4)
      expect(
        houseWin(
          s,
          moves,
          moves.map((m) => applyMove(s, m, R)),
          Infinity,
        ),
      ).toBeUndefined()
    }
  })
  it('allows a forced capture and prefers a direct immobilization when available', async () => {
    const s = startPosition(deserializeState('11835d63f.140.hens'), R)
    const { moves } = inspect(s, R)
    const children = moves.map((m) => applyMove(s, m, R))
    const m = houseWin(s, moves, children, Infinity)!
    expect(['21>22|', '27>22|', '28>22|']).toContain(code(m))
    expect(houseWin(s, moves, children, 0)).toBeUndefined()
    const job = { kind: 'hint', variant: 'R', state: s } as const
    expect(await decide(job)).toMatchObject({ outcome: 'HEN_WIN', upper: 3, assurance: 'winning' })
    const b = startPosition(deserializeState('2002571b.24.hens'), R)
    const q = await decide({ ...job, state: b })
    expect(inspect(applyMove(b, q.move!, R), R).result?.reason).toBe('foxes-blocked')
  })
})
describe('Public threefold', () => {
  it('counts the initial occurrence, adjudicates, undoes, exports and replays', () => {
    const g = game(10),
      back = step(g, -1),
      b = at(back.history)
    expect(outcome(g)?.reason).toBe('threefold')
    expect(outcome(back)).toBeNull()
    expect(step(unpack(pack(back, true)), 1)).toEqual(g)
    expect(unpack(pack(g))).toEqual(g)
    expect(shared(share(b, 'R')).state).toEqual(b)
    expect(() => unpack({ ...pack(g), format: 'fox-hen/1' })).toThrow()
    expect(() => unpack({ ...pack(g), moves: [...sequence, ...loop] })).toThrow()
    const old = fresh({ ...initial.defaults, variant: 'D' })
    expect(unpack({ ...pack(old), format: 'fox-hen/1' })).toEqual(old)
    expect(at(g.history).visits![positionKey(at(game(2).history))]).toBe(3)
  })
  it('replays out-of-turn room resignations and agreements without overriding the board', () => {
    for (const onlineResult of [
      { reason: 'resign', winner: 'hens' },
      { reason: 'agreement', winner: 'draw' },
    ]) {
      const doc = { ...pack(game(2)), onlineResult }
      expect(outcome(unpack(pack(unpack(doc))))).toEqual(onlineResult)
      expect(() => unpack({ ...pack(game(10)), onlineResult })).toThrow()
    }
  })
  it('keeps mirrored positions distinct, and multi-jumps atomic', () => {
    const s = startPosition(lessons[4].s, R)
    const m = inspect(s, R).moves.find((m) => m.path.length > 1)!
    expect(Object.keys(applyMove(s, m, R).visits!)).toHaveLength(2)
    const x = at(game(2).history)
    expect(x.visits![positionKey(mirrorState(x))]).toBeUndefined()
    expect(Object.keys(relevant(x).visits!).length).toBeLessThan(Object.keys(x.visits!).length)
  })
  it('has a server-generated draw, private counts, rematch reset and legacy D compatibility', () => {
    for (const v of ['R', undefined] as const) {
      let r = join({ ...start('id', 'host', 'hens', 0), variant: v }, 'guest')!
      for (const [i, move] of sequence.entries()) {
        r = transition(r, i % 2 ? 1 : 0, { v: 1, id: r.id, match: 1, rev: r.rev, op: 'MOVE', move }, 1)!
        expect(r).toBeDefined()
      }
      expect(r.result?.reason).toBe(v ? 'threefold' : undefined)
      expect(view(r, 0, true)).not.toHaveProperty('visits')
      if (v) {
        r = transition(r, 0, { v: 1, id: r.id, match: 1, rev: r.rev, op: 'REMATCH', swap: true }, 1)!
        r = transition(r, 1, { v: 1, id: r.id, match: 1, rev: r.rev, op: 'AGAIN' }, 1)!
        expect(r.result).toBeNull()
        expect(r.visits).toBeUndefined()
      }
    }
  })
  it('scores a third occurrence including at the packed horizon and preserves the input', async () => {
    const s = at(game(9).history),
      before = serializeState(s)
    for (const packed of [false, true]) {
      const x = search(s, R, { depth: 2, fullRoot: true, tuning: { packed, pvs: true } })
      expect(x.actions.find((a) => code(a.move) === loop[3])).toMatchObject({
        score: 0,
        end: 'terminal',
      })
      expect(serializeState(s)).toBe(before)
    }
    const job = await decide({ state: s, kind: 'move', variant: 'R', level: 'intermediate' })
    expect(job.depth).toBeGreaterThan(0)
    expect((await decide({ state: at(game(10).history), kind: 'hint', variant: 'R' })).outcome).toBe(
      'DRAW',
    )
  })
  it('matches exhaustive cell-oracle minimax on reversible paths with and without TT', () => {
    function oracle(p: Board, d: number, i: number): number {
      const a = analyze(p, R)
      if (a.result)
        return a.result.winner === 'draw' ? 0 : (a.result.winner === 'hens' ? 1 : -1) * (1000000 - i)
      if (!d) return -7
      return (p.turn === 'hens' ? Math.max : Math.min)(
        ...a.moves.map((m) => oracle(replay(p, m), d - 1, i + 1)),
      )
    }
    const s = startPosition(deserializeState('37f.140000000.hens'), R)
    const states: GameState[] = [
      s,
      at(game(9).history),
      startPosition(placement(at(game(9).history)), R),
    ]
    for (const x of states) {
      const o = convert(x),
        moves = analyze(o, R).moves
      const d = x === s ? 5 : 3
      const scores = new Map(moves.map((m) => [code(m), oracle(replay(o, m), d - 1, 1)]))
      for (const capacity of [0, 8, 4096]) {
        const a = search(x, R, {
          capacity,
          depth: d,
          fullRoot: true,
          iterative: false,
          tuning: { packed: !!capacity, staged: true, pvs: true, evaluate: () => -7 },
        })
        expect(new Map(a.actions.map((t) => [code(t.move), t.score]))).toEqual(scores)
      }
    }
  })
})
