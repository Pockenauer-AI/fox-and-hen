import { describe, expect, it } from 'vitest'
import { deserializeState, inspect } from '../src/engine/index.ts'
import { rankTransfers, repetition as R, relevant } from '../src/engine/repetition.ts'
import { raw } from '../src/perf/moves.ts'
import { denseRank } from './dense-rank.ts'

const key = '10110007f.500.foxes'
const reply = '10110007f.40100.hens'
const prior = ['4410007f.1000100.foxes', '8410007f.10100.hens', '8410007f.300.foxes']
const current = deserializeState(key)
const base = { label: 'FOX_WIN' as const, dtm: 49 }
const draw = { label: 'DRAW' as const, dtm: null }
const saved = deserializeState([key, key + ':1', ...prior.map((p) => p + ':2')].join('|'))
const known = new Set(prior.map((p) => raw(deserializeState(p))))
const fetchRank = (k: number) => {
  if (k === raw(current)) return base
  if (k === raw(deserializeState(reply))) return { ...base, dtm: 48 }
  return known.has(k) ? draw : undefined
}

describe('Standard R and exact distance', () => {
  it('can preserve a 49-ply win after three doubled draws', () => {
    expect(inspect(saved, R).result).toBeFalsy()
    expect(rankTransfers(relevant(saved))).toBe(false)
    expect(denseRank(saved, base, fetchRank)).toBe(true)
    const doubled = { ...saved, visits: { ...saved.visits, [key]: 2 } }
    expect(denseRank(doubled, base, fetchRank)).toBe(true)
  })

  it('refuses a doubled first reply and accepts a single visit', () => {
    const s = deserializeState(key + '|' + key + ':1|' + reply + ':2')
    expect(denseRank(s, base, fetchRank)).toBe(false)
    const single = { ...s, visits: { ...s.visits, [reply]: 1 } }
    expect(denseRank(single, base, fetchRank)).toBe(true)
    for (const dtm of [0, 1, 48, 49, 50, 96]) {
      const read = (k: number) => k === raw(current) ? base : { ...base, dtm }
      expect(denseRank(s, base, read)).toBe(dtm >= 49)
    }
    const other = { label: 'HEN_WIN' as const, dtm: 1 }
    expect(denseRank(s, base, (k) => k === raw(current) ? base : other)).toBe(true)
  })

  it('requires a valid dense root and a rank for every relevant double', () => {
    expect(denseRank(saved, base, undefined)).toBe(false)
    expect(denseRank(saved, draw, fetchRank)).toBe(false)
    expect(denseRank(saved, { ...base, dtm: 48 }, fetchRank)).toBe(false)
    expect(denseRank(saved, base, () => { throw Error('missing') })).toBe(false)
    for (const k of known) {
      expect(denseRank(saved, base, (i) => i === k ? undefined : fetchRank(i))).toBe(false)
      expect(denseRank(saved, base, (i) => i === k ? { ...base, dtm: NaN } : fetchRank(i))).toBe(false)
    }
  })

  it('rejects terminal, absent and malformed history', () => {
    expect(denseRank(current, base, fetchRank)).toBe(false)
    for (const visits of [
      {},
      { [key]: 3 },
      { [key]: 1, [reply]: 0 },
      { [key]: 1, ['0' + reply]: 2 },
      { [key]: 1, invalid: 2 },
      { [key]: 1, [Symbol('invalid')]: 2 },
      Object.create({ [reply]: 1 }),
      Object.defineProperty({ [key]: 1 }, reply, { get: () => 1 }),
    ]) expect(denseRank({ ...current, visits }, base, fetchRank)).toBe(false)
  })
})
