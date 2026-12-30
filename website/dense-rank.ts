// Additional root-only transfer for a live Standard R decision rejected
// by rankTransfers. The sole evidence source must be the current verified
// dense D reader. Neither local policies nor search scores are sufficient.
import {
  deserializeState,
  positionKey,
  type GameState,
} from '../src/engine/index.ts'
import { placement, relevant } from '../src/engine/repetition.ts'
import { raw } from '../src/perf/moves.ts'
import type { Outcome } from '../src/exact/schema.ts'

type Exact = { label: Outcome; dtm: number | null }
type Read = (k: number) => Exact | undefined

function valid(f: Exact) {
  if (f.label === 'DRAW') return f.dtm === null
  return (
    (f.label === 'FOX_WIN' || f.label === 'HEN_WIN') &&
    f.dtm !== null && Number.isSafeInteger(f.dtm) && f.dtm >= 0
  )
}

// On every branch of an optimal D winning strategy, even after an
// arbitrary losing-side choice, the winner is fixed and its distance
// strictly decreases. A past double outside that set cannot become a
// third occurrence. A single visit cannot become a third either.
// Inspect physical terminals, including the current third visit, first.
export function denseRank(s: GameState, base: Exact | undefined, lookup: Read | undefined) {
  if (!lookup || !base || !valid(base) || base.dtm === null || base.dtm === 0) return false
  if (!s.visits || typeof s.visits !== 'object') return false
  if (typeof s.hens !== 'bigint' || typeof s.foxes !== 'bigint') return false
  if (s.turn !== 'foxes' && s.turn !== 'hens') return false
  try {
    // Parse before packing. Invalid, aliased or unknown priors must not
    // grant authority. Supplied counts can describe hypothetical pasts.
    const proto = Object.getPrototypeOf(s.visits)
    if (proto !== null && proto !== Object.prototype) return false
    const here = positionKey(s)
    const visits: Record<string, number> = Object.create(null)
    for (const key of Reflect.ownKeys(s.visits)) {
      if (typeof key !== 'string') return false
      const d = Object.getOwnPropertyDescriptor(s.visits, key)
      if (!d || !d.enumerable || (d.value !== 1 && d.value !== 2)) return false
      const state = deserializeState(key)
      if (state.visits || positionKey(state) !== key) return false
      visits[key] = d.value
    }
    if (!visits[here]) return false
    const current = lookup(raw(placement(s)))
    if (current?.label !== base.label || current.dtm !== base.dtm) return false
    const active = relevant({ ...placement(s), visits }).visits!
    for (const [key, count] of Object.entries(active)) {
      if (key === here || count !== 2) continue
      const q = lookup(raw(placement(deserializeState(key))))
      if (!q || !valid(q)) return false
      if (q.label === base.label && (q.dtm === null || q.dtm < base.dtm)) return false
    }
    return true
  } catch {
    return false
  }
}
