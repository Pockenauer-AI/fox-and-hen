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
import { attack, utility } from './aggressive.ts'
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
