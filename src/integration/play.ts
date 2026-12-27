import type { Probe } from './evidence.ts'
import { requireProbe } from '#regional-guard'
import { code, win, variant, type Claim } from '../exact/schema.ts'
import {
  inspect,
  positionKey,
  applyMove,
  type GameState,
  type Rules,
  type Move,
} from '../engine/index.ts'
import { identity } from '../search/table.ts'
import { need } from '../proof/guard.ts'

export function compatible(p: Probe, s: GameState, r: Rules) {
  const v = variant(r)
  need(v && !s.visits, 'Regional play requires a supported history-free context')
  requireProbe(p, v)
}
export function exactValue(p: Probe, s: GameState, policy = false): Claim | undefined {
  const id = identity(s, false).raw,
    f = p.fact(id)
  if (
    f.label !== 'DRAW' &&
    ((f.label !== 'HEN_WIN' && f.label !== 'FOX_WIN') || f.dtm === null || f.dtm > 499800)
  )
    return
  const key = positionKey(s)
  let choice: string | null = null
  if (policy) {
    const a = p.policy(key)
    if (a && (a.policy === 'distance' || f.label === 'DRAW')) choice = a.action
    else
      for (const h of p.regions) {
        const x = h.lookupValue(id)
        if (x?.label === f.label && x.dtm === f.dtm) {
          choice = h.actions(key, f.label === 'DRAW' ? 'outcome' : 'distance')[0] ?? null
          if (choice) break
        }
      }
    if (!choice && f.label === 'DRAW') {
      // Opposite independently certified safety claims also entail a draw.
      for (const h of p.regions) {
        const safe = h.actions(key, 'safety')[0]
        if (safe) {
          choice = safe
          break
        }
      }
    }
    need(choice, 'Cannot reconstruct optimal action')
  }
  return { key, outcome: f.label, rank: f.dtm, dtm: f.dtm, reason: null, choice }
}
export type Assurance = 'optimal' | 'winning' | 'safe' | 'heuristic' | 'unsupported'
export function recommendation(
  p: Probe,
  s: GameState,
  r: Rules,
  moves: readonly Move[],
): { action: string; assurance: Assurance } | undefined {
  compatible(p, s, r)
  if (inspect(s, r).result) return
  const x = exactValue(p, s, true)
  if (x?.choice) return { action: x.choice, assurance: 'optimal' }
  const key = positionKey(s),
    own = win(s.turn)
  for (const h of p.regions)
    if (h.lookupOutcome(key) === own) {
      // The approved private progress rank can validate a policy even at WDL level.
      const action = h.lookupPolicy(key) ?? h.actions(key, 'winning')[0]
      if (action) return { action, assurance: 'winning' }
    }
  let safe: string | undefined
  for (const h of p.regions)
    if (h.lookupSafety(key) & (s.turn === 'hens' ? 4 : 8)) safe ??= h.actions(key, 'safety')[0]
  for (const m of moves) {
    const child = applyMove(s, m, r),
      end = inspect(child, r).result
    const value = end
      ? end.winner === 'draw'
        ? 'DRAW'
        : win(end.winner)
      : p.outcome(positionKey(child))
    if (value === own) return { action: code(m), assurance: 'winning' }
    if (value === 'DRAW' || value === (s.turn === 'hens' ? 'HEN_SAFE' : 'FOX_SAFE')) safe ??= code(m)
  }
  if (safe) return { action: safe, assurance: 'safe' }
}
