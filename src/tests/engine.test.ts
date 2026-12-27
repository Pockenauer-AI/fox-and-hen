import { describe, expect, it } from 'vitest'
import {
  applyMove,
  at,
  canonicalizeState,
  count,
  createInitialState,
  defaultRules as rules,
  deserializeState,
  full,
  getGameResult,
  getLegalMoves,
  hashState,
  house,
  inspect,
  isLegalMove,
  jumps,
  mask,
  mirrorId,
  mirrorState,
  neighbors,
  nodes,
  serializeState,
  startPosition,
  valid,
  type Move,
  type Side,
} from '../engine/index.ts'
import { RandomAgent, seededRandom } from '../agents/Agent.ts'
import { runGame } from '../simulation/GameRunner.ts'
import { tournament } from '../simulation/Tournament.ts'
import { begin, push, seek } from '../ui/history.ts'

const initial = createInitialState()
const custom = (hens: number[], foxes: number[], turn: Side = 'foxes') =>
  startPosition({ hens: mask(hens), foxes: mask(foxes), turn })
const step = (from: number, to: number): Move => ({ from, path: [to], captures: [] })
const branch = custom([1, 4, 5, 20, 21, 22, 23, 24, 25, 26, 27, 28], [0, 31])
const short = { from: 0, path: [2, 8], captures: [1, 4] }
const loop = { from: 0, path: [2, 10, 0], captures: [1, 5, 4] }
const reverse = { from: 0, path: [10, 2, 0], captures: [4, 5, 1] }
const cycle = custom([0, 1, 2, 3, 4, 5, 6, 8, 9], [30, 32], 'hens')
const cycleMoves = [step(6, 7), step(30, 31), step(7, 6), step(31, 30)]

describe('physical board', () => {
  it('uses the cross and row-major numbering', () => {
    expect(nodes).toHaveLength(33)
    expect(nodes.map((n) => n.y)).toEqual([
      0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 5, 5, 5, 6, 6, 6,
    ])
    expect([valid(2, 7), valid(-1, 3), valid(5, 1), valid(2, 1.5)]).toEqual([false, false, false, false])
    expect(at(4, 6)).toBe(32)
    expect(house).toBe(mask([0, 1, 2, 3, 4, 5, 8, 9, 10]))
    expect(count(house)).toBe(9)
  })
  it('matches the opening, including bit 32', () => {
    expect(initial).toEqual({ hens: full ^ 8191n, foxes: mask([8, 10]), turn: 'hens' })
    expect(count(initial.hens)).toBe(20)
    expect(count(initial.foxes)).toBe(2)
  })
  it('matches all board lines, independently listing photo diagonals', () => {
    const diagonals =
      '0-4 2-4 4-8 4-10 6-14 8-14 8-16 10-16 10-18 12-18 14-20 14-22 16-22 16-24 18-24 18-26 22-28 24-28 28-30 28-32'.split(
        ' ',
      )
    for (const a of nodes)
      for (const b of nodes) {
        const expected =
          Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1 ||
          diagonals.includes([Math.min(a.id, b.id), Math.max(a.id, b.id)].join('-'))
        expect(neighbors[a.id].includes(b.id)).toBe(expected)
        expect(neighbors[a.id].includes(b.id)).toBe(neighbors[b.id].includes(a.id))
      }
  })
  it('has all 104 directed straight jumps with reversible segments', () => {
    expect(jumps.flat()).toHaveLength(104)
    for (const a of nodes)
      for (const j of jumps[a.id]) {
        const b = nodes[j.over],
          c = nodes[j.to]
        expect(neighbors[a.id]).toContain(j.over)
        expect(neighbors[b.id]).toContain(j.to)
        expect([a.x + c.x, a.y + c.y]).toEqual([2 * b.x, 2 * b.y])
        expect(jumps[c.id]).toContainEqual({ over: b.id, to: a.id })
      }
  })
})
describe('steps and captures', () => {
  it('selects only the seven legal opening steps', () => {
    expect(getLegalMoves(initial)).toEqual([
      step(13, 6),
      step(14, 6),
      step(14, 7),
      step(16, 9),
      step(18, 11),
      step(18, 12),
      step(19, 12),
    ])
    for (const m of [step(8, 3), step(13, 7), step(15, 8), step(20, 6), step(32, 33)]) {
      expect(isLegalMove(initial, m)).toBe(false)
      expect(() => applyMove(initial, m)).toThrow()
    }
  })
  it('restricts sideways steps to the configured direction and nodes', () => {
    const p = custom([1, 7, 12, 16, 22, 23, 24, 27, 28, 29], [30, 32], 'hens')
    for (const sideways of ['all', 'none', 'entrance'] as const) {
      const r = { ...rules, sideways }
      for (const m of [step(7, 8), step(12, 11)]) expect(isLegalMove(p, m, r)).toBe(sideways !== 'none')
      for (const m of [step(7, 6), step(1, 2), step(16, 17)])
        expect(isLegalMove(p, m, r)).toBe(sideways === 'all')
      expect(isLegalMove(p, step(1, 4), r)).toBe(false)
      expect(isLegalMove(p, step(16, 8), r)).toBe(true)
      expect(isLegalMove(p, step(16, 4), r)).toBe(false)
    }
  })
  it('allows ordinary fox steps in all directions with empty landings', () => {
    const p = custom([20, 21, 22, 23, 24, 25, 26, 27, 28], [4, 32])
    expect(getLegalMoves(p).filter((m) => m.from === 4)).toEqual(neighbors[4].map((to) => step(4, to)))
    expect(isLegalMove(p, step(4, 16))).toBe(false)
    expect(isLegalMove(p, step(32, 28))).toBe(false)
  })
  it('enforces a single capture globally and rejects incorrect paths and victims', () => {
    const p = custom([1, 20, 21, 22, 23, 24, 25, 26, 27], [0, 31])
    const m = { from: 0, path: [2], captures: [1] }
    expect(getLegalMoves(p)).toEqual([m])
    expect(isLegalMove(p, step(31, 30))).toBe(false)
    expect(isLegalMove(p, step(31, 30), { ...rules, mandatoryCapture: false })).toBe(true)
    expect(isLegalMove(p, { ...m, captures: [20] })).toBe(false)
    expect(isLegalMove(p, { ...m, path: [4] })).toBe(false)
    expect(applyMove(p, m).hens).toBe(p.hens ^ 2n)
  })
  it('allows shorter branches and distinct loops, immediately clearing victims', () => {
    expect(getLegalMoves(branch)).toEqual([short, loop, reverse])
    const next = applyMove(branch, loop)
    expect(next.foxes).toBe(branch.foxes)
    expect(next.hens).toBe(branch.hens ^ mask([1, 5, 4]))
    expect(next.turn).toBe('hens')
    expect(next).toEqual(applyMove(branch, reverse))
    expect(applyMove(branch, short).foxes).toBe(mask([8, 31]))
  })
  it('lets either capturing fox play and never combines their chains', () => {
    const p = custom([1, 7, 11, 13, 19, 20, 21, 25, 26, 31], [0, 30])
    const moves = getLegalMoves(p)
    expect(moves).toEqual([
      { from: 0, path: [2], captures: [1] },
      { from: 30, path: [32], captures: [31] },
    ])
    for (const move of moves) expect(applyMove(p, move).turn).toBe('hens')
  })
  it('distinguishes forced start and forced continuation', () => {
    const prefix = { from: 0, path: [2], captures: [1] }
    expect(isLegalMove(branch, prefix)).toBe(false)
    expect(isLegalMove(branch, prefix, { ...rules, mandatoryCapture: false })).toBe(false)
    const r = { ...rules, mandatoryContinuation: false }
    expect(applyMove(branch, prefix, r).turn).toBe('hens')
    expect(isLegalMove(branch, step(31, 30), r)).toBe(false)
  })
  it('ends a jump chain when the hen count reaches eight', () => {
    const p = custom([1, 4, 5, 20, 21, 22, 23, 24, 25], [0, 31])
    expect(getLegalMoves(p).map((m) => m.path)).toEqual([[2], [10]])
  })
})
describe('outcomes and history', () => {
  it.each([
    [custom([0, 1, 2, 3, 4, 5, 8, 9, 10], [30, 32]), 'hens', 'henhouse'],
    [custom([1, 3, 4, 5, 8, 10, 30, 31, 32], [0, 2]), 'hens', 'foxes-blocked'],
    [custom([0, 1, 2, 3, 4, 5, 6, 7], [30, 32]), 'foxes', 'too-few-hens'],
    [custom([0, 1, 2, 3, 4, 5, 6, 7, 8], [9, 10], 'hens'), 'foxes', 'hens-blocked'],
  ] as const)('stops at %o', (p, winner, reason) => {
    expect(getGameResult(p)).toEqual({ winner, reason })
    expect(getLegalMoves(p)).toEqual([])
    expect(() => applyMove(p, step(0, 1))).toThrow()
  })
  it('counts exact occurrences only when enabled and mirrors all history', () => {
    for (const threefold of [true, false]) {
      const r = { ...rules, threefold }
      let p = startPosition(cycle, r)
      const first = hashState(p, r)
      for (let i = 0; i < 8; i++) {
        expect(getGameResult(p, r)).toBeNull()
        p = applyMove(p, cycleMoves[i % 4], r)
        expect(deserializeState(serializeState(p))).toEqual(p)
        expect(mirrorState(mirrorState(p))).toEqual(p)
      }
      expect(hashState(p, r) === first).toBe(!threefold)
      expect(getGameResult(p, r)).toEqual(threefold ? { winner: 'draw', reason: 'threefold' } : null)
      if (threefold) {
        expect(getLegalMoves(mirrorState(p), r)).toEqual([])
        expect(() => getLegalMoves(p)).toThrow()
      }
    }
  })
  it('rejects invalid boards and malformed occurrence maps', () => {
    for (const s of [
      '0.1.hens',
      '1.3.foxes',
      '200000000.3.hens',
      '0.3.both',
      '0.3.hens|0.3.hens:4',
      '0.3.hens|0.3.foxes:1',
    ])
      expect(() => deserializeState(s)).toThrow()
  })
  it('has stable side- and rule-specific keys and immutable state transitions', () => {
    const p = Object.freeze(createInitialState())
    expect(hashState(p)).toBe(hashState(deserializeState(serializeState(p))))
    expect(hashState(p)).not.toBe(hashState({ ...p, turn: 'foxes' }))
    for (const changes of [
      { mandatoryCapture: false },
      { mandatoryContinuation: false },
      { threefold: true },
      { sideways: 'none' as const },
    ])
      expect(hashState(p)).not.toBe(hashState(p, { ...rules, ...changes }))
    const h = push(begin(p), step(13, 6), rules)
    const undone = seek(h, 0)
    expect(undone.entries[undone.index].state).toEqual(initial)
    expect(seek(undone, 1)).toEqual(h)
    const replacement = push(undone, step(14, 6), rules)
    expect(replacement.entries).toHaveLength(2)
    expect(replacement.entries[1]).not.toEqual(h.entries[1])
  })
})

const agent = new RandomAgent()
const options = { hens: agent, foxes: agent, seed: 42, maxPlies: 500, rules }
it('samples all complete paths, including two with the same destination', () => {
  const moves = getLegalMoves(branch)
  expect(
    [0, 0.5, 0.99999].map((value) => agent.selectMove(branch, moves, { rules, random: () => value })),
  ).toEqual([short, loop, reverse])
})
it('respects cancellation and rejects an illegal async agent response', async () => {
  const controller = new AbortController()
  controller.abort()
  await expect(runGame({ ...options, signal: controller.signal })).rejects.toMatchObject({
    name: 'AbortError',
  })
  await expect(
    runGame({ ...options, hens: { name: 'bad', selectMove: async () => step(32, 0) } }),
  ).rejects.toThrow('Illegal move')
})
it('reproduces tournaments and counts truncations separately, checking wins at the cap', async () => {
  const games = await tournament(options, 12)
  expect(games.results).toEqual((await tournament(options, 12)).results)
  expect((await runGame({ ...options, maxPlies: 1 })).winner).toBe('truncated')
  const p = custom([1, 4, 5, 20, 21, 22, 23, 24, 25], [0, 31])
  expect((await runGame({ ...options, initial: p, maxPlies: 1 })).winner).toBe('foxes')
})

it('preserves invariants and mirror equivalence over 4,000 plies and all sibling moves', () => {
  const random = seededRandom(905)
  let p = initial
  let r = rules
  const sorted = (ms: Move[]) =>
    ms
      .map((m) => JSON.stringify(m))
      .sort()
      .join(';')
  for (let i = 0; i < 4000; i++) {
    const { moves, result } = inspect(p, r)
    if (result) {
      expect(getLegalMoves(p, r)).toEqual([])
      r = {
        ...rules,
        sideways: (['none', 'entrance', 'all'] as const)[i % 3],
        mandatoryCapture: random() < 0.6,
        mandatoryContinuation: random() < 0.6,
      }
      p = initial
      i--
      continue
    }
    const reflected = mirrorState(p)
    expect(sorted(moves)).toBe(sorted(getLegalMoves(p, r)))
    expect(serializeState(canonicalizeState(p))).toBe(serializeState(canonicalizeState(reflected)))
    expect(sorted(getLegalMoves(reflected, r))).toBe(
      sorted(
        moves.map((m) => ({
          from: mirrorId[m.from],
          path: m.path.map((x) => mirrorId[x]),
          captures: m.captures.map((x) => mirrorId[x]),
        })),
      ),
    )
    const successors = moves.map((m) => {
      const q = applyMove(p, m, r)
      if (
        q.hens & q.foxes ||
        (q.hens | q.foxes) & ~full ||
        count(q.foxes) !== 2 ||
        count(q.hens) !== count(p.hens) - m.captures.length ||
        q.turn === p.turn
      )
        throw new Error('Bad transition at ' + serializeState(p))
      return q
    })
    p = successors[Math.floor(random() * moves.length)]
  }
}, 30000)
