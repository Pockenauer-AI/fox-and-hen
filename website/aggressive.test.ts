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
import { fresh, initial, levels, pack, restore, unpack } from './session.ts'
import { lessons } from './lessons.ts'
import type { Decision } from './protocol.ts'

describe('Playing styles', () => {
  it('uses the controlled side for every outcome', () => {
    for (const side of ['hens', 'foxes'] as const) {
      expect(utility(side, side)).toBe(1)
      expect(utility(side, side === 'hens' ? 'foxes' : 'hens')).toBe(-1)
      expect(utility(side, 'draw')).toBe(-1)
    }
  })
  it('defaults new games to aggressive and respects explicit style and old saves', () => {
    const { defaults } = initial
    expect(defaults.style).toBe('aggressive')
    const game = pack(fresh({ ...defaults, style: 'optimal' }))
    const load = (style?: string) =>
      restore(() =>
        JSON.stringify({ version: 2, game, prefs: { defaults: { ...defaults, style } } }),
      )
    expect(load('optimal').prefs.defaults.style).toBe('optimal')
    expect(load().prefs.defaults.style).toBe('aggressive')
    expect(load().game.config.style).toBe('optimal')
    expect(unpack({ ...game, config: { ...defaults, style: undefined } }).config.style).toBe(
      'optimal',
    )
    expect(() => unpack({ ...game, config: { ...defaults, style: 'bad' } })).toThrow()
  })
  it('takes immediate victories for both sides on every level', async () => {
    for (const level of levels) {
      for (const { s } of [lessons[5], lessons[6]]) {
        const state = startPosition(s, R)
        const d = await decide({ state, level, variant: 'R', style: 'aggressive', kind: 'move' })
        expect(inspect(descend(state, d.move!), R).result?.winner).toBe(s.turn)
      }
    }
  })
  it('keeps recommendations and analysis independent of style', async () => {
    const state = startPosition(deserializeState('11835d63f.140.hens'), R)
    for (const kind of ['hint', 'analyse', 'deep', 'review', 'control'] as const) {
      const job = { kind, variant: 'R', state } as const
      const d = await decide({ ...job, style: 'aggressive' })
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
        style: 'aggressive',
      })
      expect(isLegalMove(state, d.move!, R)).toBe(true)
      if (state.turn === 'hens')
        expect(inspect(descend(state, d.move!), R).result?.winner).toBe('draw')
      else expect(d.move!.captures.length).toBeGreaterThan(0)
    }
  })
})
