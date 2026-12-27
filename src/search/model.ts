import { Evaluator, features, profiles } from '../agents/evaluation.ts'
import type { GameState, Move, Rules } from '../engine/index.ts'
import type { Outcome } from '../exact/schema.ts'

// Frozen M5 training artifacts. Regression tests compare these with D-fit.json.
export const fitted = {
  classification: [
    -372.888, 265, -75, 173.703, 134.965, -128.785, -370.008, -60.005, -63.256, -540.028, -31.144,
    -37.941, 67.326, 87.668, 30, 28.021, 28.461, 18.053, 229.53, -84.338, 12,
  ],
  pairwise: [
    -345, 265, -75, 184.999, 158, -104.08, -370.002, -60.001, -91.846, -540.006, -31.877, -22.722,
    154.367, 176.036, 30, 24.313, 62, 12, 221.622, -77.998, 12,
  ],
}
export const models = [...profiles, 'classification', 'pairwise'] as const
export type Model = (typeof models)[number]
export function evaluator(m: Model) {
  return m === 'classification' || m === 'pairwise'
    ? new Evaluator({ profile: 'H4', weights: fitted[m] })
    : new Evaluator({ profile: m })
}
export function estimate(ev: Evaluator, s: GameState, r: Rules, moves: readonly Move[]) {
  return ev.score(features(s, r, moves, ev.config.weights ? 'H4' : ev.config.profile, ev.config.cheap))
}
export const mate = 1000000
export function decisive(outcome: Outcome, d: number | null, ply: number) {
  if (outcome === 'DRAW') return 0
  if (d === null || d < 0 || !Number.isSafeInteger(d) || d + ply >= mate / 2)
    throw Error('Unsupported winning distance')
  return (outcome === 'HEN_WIN' ? 1 : -1) * (mate - d - ply)
}
export function normalize(score: number, ply: number) {
  return Math.abs(score) > mate / 2 ? score + Math.sign(score) * ply : score
}
export type Bound = 'EXACT' | 'LOWER' | 'UPPER'
export const bound = (score: number, a: number, b: number): Bound =>
  score <= a ? 'UPPER' : score >= b ? 'LOWER' : 'EXACT'
