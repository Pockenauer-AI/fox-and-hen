import { describe, it, expect } from 'vitest'
import {
  createInitialState,
  deserializeState,
  inspect,
  isLegalMove,
  positionKey,
  startPosition,
} from '../src/engine/index.ts'
import { descend, repetition as R } from '../src/engine/repetition.ts'
import { code } from '../src/exact/schema.ts'
import { attack, protectHens, utility } from './aggressive.ts'
import { decide } from './engine.ts'
import { fresh, initial, levels, pack, restore, unpack, persist, restart, play, importGame, shared, share } from './session.ts'
import { lessons } from './lessons.ts'
import type { Decision } from './protocol.ts'

describe('Unified opponent', () => {
  it('uses the controlled side for every outcome', () => {
    for (const side of ['hens', 'foxes'] as const) {
      expect(utility(side, side)).toBe(1)
      expect(utility(side, side === 'hens' ? 'foxes' : 'hens')).toBe(0)
      expect(utility(side, 'draw')).toBe(0)
    }
  })
  it('migrates preferences, saved games, archives and imports without controller overrides', () => {
    const { defaults } = initial
    expect(Object.keys(defaults).sort()).toEqual(['level', 'mode', 'side', 'variant'])
    const root = createInitialState(R)
    const game = pack(play(fresh(defaults, root), inspect(root, R).moves[0]), true)
    for (const style of [undefined, 'optimal', 'aggressive']) {
      for (const engine of [undefined, 'classic', 'auto', 'fast', 'specialist', 'neural']) {
        const config = { ...defaults, level: 'master' as const, style, engine, book: true }
        const old = { ...game, config }
        const expected = { ...defaults, level: 'master' }
        const prefs = { ...initial, defaults: config, lesson: 7, lang: 'de' as const }
        const store = restore(() =>
          JSON.stringify({ version: 2, game: old, prefs, archive: [old] }),
        )
        expect(store.error).toBe(false)
        expect(store.prefs).toEqual({ ...prefs, defaults: expected })
        expect(store.game.config).toEqual(expected)
        expect(restart(store.game).config).toEqual(expected)
        expect(store.archive[0]).toEqual(store.game)
        expect(importGame(JSON.stringify(old))).toEqual(store.game)
        expect(pack(store.game)).toEqual({ ...game, config: expected })
        let text = ''
        expect(persist(prefs, store.game, store.archive, (s) => (text = s))).toBe(true)
        expect(text).not.toMatch(/"(style|engine|book)"/)
        expect(restore(() => text)).toEqual(store)
      }
    }
    expect(shared(share(root, 'R') + '&engine=classic&style=optimal&book=1')).toEqual({
      state: root, variant: 'R',
    })
    expect(() => unpack({ ...game, config: { ...defaults, style: 'bad' } })).toThrow()
  })
  it('takes immediate victories for both sides on every level', async () => {
    for (const level of levels) {
      for (const { s } of [lessons[5], lessons[6]]) {
        const state = startPosition(s, R)
        const d = await decide({ state, level, variant: 'R', kind: 'move' })
        expect(inspect(descend(state, d.move!), R).result?.winner).toBe(s.turn)
      }
    }
  })
  it('keeps recommendations and analysis independent of style', async () => {
    const state = startPosition(deserializeState('11835d63f.140.hens'), R)
    for (const kind of ['hint', 'analyse', 'deep', 'review', 'control'] as const) {
      const job = { kind, variant: 'R', state } as const
      const historicalJob = { ...job, style: 'aggressive' }
      const d = await decide(historicalJob)
      expect(d.practical).toBeUndefined()
      expect(d.assurance).toBe('winning')
      expect(code(d.move!)).toBe(code((await decide(job)).move!))
    }
  })
  it('declines a third occurrence for a live line without claiming proof', () => {
    const root = createInitialState(R)
    const moves = inspect(root, R).moves
    const double = positionKey(descend(root, moves[0]))
    const state = { ...root, visits: { ...root.visits, [double]: 2 } }
    const children = moves.map((m) => descend(state, m))
    const draw: Decision = {
      move: moves[0],
      assurance: 'exact',
      engine: 'D',
      outcome: 'DRAW',
      proof: 'example',
      lines: [],
      pv: [moves[0]],
      elapsed: 0,
      depth: 0,
      visits: 0,
      source: 'ready',
      hits: 1,
    }
    const pick = (d: Decision) =>
      attack(state, R, moves, children, () => ({ label: 'DRAW', dtm: null }), d, Infinity, [], true)
    expect(inspect(children[0], R).result?.reason).toBe('threefold')
    const d = pick(draw)
    expect(code(d.move!)).not.toBe(code(moves[0]))
    expect(isLegalMove(state, d.move!, R)).toBe(true)
    expect(d.assurance).toBe('estimate')
    expect(d.proof).toBeUndefined()
    expect(d.outcome).toBeUndefined()
    const won: Decision = { ...draw, move: moves[1], outcome: 'HEN_WIN' }
    expect(pick(won)).toBe(won)
  })
  it('retains a mandatory draw and complete jumps', async () => {
    const root = createInitialState(R)
    const visits = { ...root.visits }
    for (const m of inspect(root, R).moves) visits[positionKey(descend(root, m))] = 2
    for (const state of [{ ...root, visits }, startPosition(lessons[4].s, R)]) {
      const d = await decide({
        state,
        variant: 'R',
        kind: 'move',
        level: 'intermediate',
      })
      expect(isLegalMove(state, d.move!, R)).toBe(true)
      if (state.turn === 'hens')
        expect(inspect(descend(state, d.move!), R).result?.winner).toBe('draw')
      else expect(d.move!.captures.length).toBeGreaterThan(0)
    }
  })
})

describe('Hens defending the flock', () => {
  const exposed = '1f9bad0c0.110.hens|1f9bad0c0.110.hens:1|1f9bad0c0.210.foxes:1'
  const trap = '111003b7f.40400.hens|1110039ff.4010000.hens:1|111003aff.4000400.hens:1|111003aff.4010000.foxes:1|111003b7f.4000400.foxes:1|111003b7f.40400.hens:1'
  function fixture(text: string, choices: string[]) {
    const s = deserializeState(text)
    const moves = inspect(s, R).moves
    const children = moves.map((m) => descend(s, m))
    const lines = choices.map((k, i) => {
      const move = moves.find((m) => code(m) === k)!
      expect(move).toBeDefined()
      return { move, pv: [move], score: 60 - 10 * i }
    })
    const d: Decision = {
      ...lines[0], lines, engine: 'H8V', assurance: 'estimate',
      elapsed: 0, depth: 4, visits: 1234, source: 'ready', hits: 0,
    }
    const test = (base = d, choice = d, until = Infinity) =>
      protectHens(s, R, moves, children, () => undefined, base, choice, [], until)
    return { s, d, test }
  }

  it('chooses a searched quiet move over a four-hen chain', () => {
    const { s, d, test } = fixture(exposed, ['24>16|', '15>16|'])
    const offered = inspect(descend(s, d.move!), R)
    expect(Math.max(...offered.moves.map((a) => a.captures.length))).toBe(4)
    const keep = test()
    expect(code(keep.move!)).toBe('15>16|')
    expect(keep.lines[0].move).toEqual(keep.move)
    expect(keep.pv[0]).toEqual(keep.move)
    expect(keep.score).toBe(keep.lines[0].score)
    expect(keep.assurance).toBe('estimate')
    expect(keep.proof).toBeUndefined()
    expect(inspect(descend(s, keep.move!), R).moves.every((m) => !m.captures.length)).toBe(true)
  })

  it('keeps a sacrifice that fills the house after every capture', () => {
    const { s, d, test } = fixture(trap, ['24>16|', '6>7|'])
    const b = descend(s, d.move!)
    const replies = inspect(b, R).moves
    expect(replies.length).toBeGreaterThan(0)
    for (const jump of replies) {
      expect(jump.captures.length).toBe(1)
      const next = descend(b, jump)
      const closes = inspect(next, R).moves.some(
        (m) => inspect(descend(next, m), R).result?.winner === 'hens',
      )
      expect(closes).toBe(true)
    }
    expect(test()).toBe(d)
  })

  it('preserves proof, search wins, safe answers and the completed move on expiry', () => {
    const { d, test } = fixture(exposed, ['24>16|', '15>16|'])
    const won: Decision = { ...d, outcome: 'HEN_WIN', assurance: 'winning', proof: 'rules', upper: 7 }
    expect(test(d, won)).toBe(won)
    expect(test({ ...d, score: 999993 })).toBe(d)
    const safe: Decision = { ...d, assurance: 'safe' }
    expect(test(safe, safe)).toBe(safe)
    expect(test(d, d, 0)).toBe(d)
    expect(test({ ...d, lines: [d.lines[0], { ...d.lines[1], score: -999998 }] })).toBe(d)
  })

  it('can stop comparing formations without returning to an exposed move', () => {
    const { s, d } = fixture(exposed, ['24>16|', '15>16|'])
    const moves = inspect(s, R).moves
    const children = moves.map((m) => descend(s, m))
    const result = protectHens(s, R, moves, children, () => undefined, d, d, [], 0, Infinity)
    expect(code(result.move!)).toBe('15>16|')
    expect(result.pv[0]).toEqual(result.move)
    expect(result.assurance).toBe('estimate')
    expect(result.score).toBe(d.lines[1].score)
    const stop = protectHens(s, R, moves, children, () => undefined, d, d, [], 0, 0)
    expect(stop).toBe(d)
  })

  it('keeps hens safe even if no search iteration finishes', async () => {
    const s = deserializeState('183be7840.101.hens|183be7840.101.hens:1|183be7840.110.foxes:1')
    const proposed = inspect(s, R).moves.find((m) => code(m) === '6>7|')!
    expect(inspect(descend(s, proposed), R).moves.some((m) => m.captures.length === 2)).toBe(true)
    const result = await decide({kind: 'move', variant: 'R', state: s, level: 'intermediate', nodes: 0, seed: 51})
    expect(result.assurance).toBe('fallback')
    expect(result.score).toBeUndefined()
    expect(result.proof).toBeUndefined()
    expect(result.depth).toBe(0)
    expect(isLegalMove(s, result.move!, R)).toBe(true)
    expect(inspect(descend(s, result.move!), R).moves.some((m) => m.captures.length)).toBe(false)
  })

  it('does not call an unavoidable jump a safe alternative', () => {
    const { d, test } = fixture(exposed, ['24>16|', '24>18|', '17>16|'])
    expect(test()).toBe(d)
  })
})
