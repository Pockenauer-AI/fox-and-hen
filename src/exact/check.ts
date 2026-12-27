// Independent proof kernel. Its only game implementation is the array-board oracle.
import * as ref from '../reference/engine.ts'
import {
  code,
  header,
  format,
  ids,
  rules,
  type Variant,
  type Outcome,
  type Claim,
  type ProofRow,
  type Certificate,
  type TableFile,
} from './schema.ts'
import type { Side } from '../engine/types.ts'

function requireThat(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg)
}
export function encode(p: ref.Board, mirror = false) {
  let h = 0,
    f = 0
  for (const i of ref.ids) {
    const b = 2 ** (mirror ? ref.reflect[i] : i)
    if (p.cells[i] === 'H') h += b
    if (p.cells[i] === 'F') f += b
  }
  return h.toString(16) + '.' + f.toString(16) + '.' + p.turn
}
export function decode(key: string): ref.Board {
  requireThat(
    typeof key === 'string' && /^[0-9a-f]{1,9}\.[0-9a-f]{1,9}\.(hens|foxes)$/.test(key),
    'Bad key',
  )
  const [a, b, t] = key.split('.'),
    h = parseInt(a, 16),
    f = parseInt(b, 16)
  const cells = ref.ids.map((i): ref.Cell =>
    Math.floor(h / 2 ** i) % 2 ? 'H' : Math.floor(f / 2 ** i) % 2 ? 'F' : '.',
  )
  const p: ref.Board = { cells, turn: t as Side }
  requireThat(
    encode(p) === key &&
      cells.filter((x) => x === 'F').length === 2 &&
      cells.filter((x) => x === 'H').length <= 20,
    'Invalid occupancy',
  )
  return p
}
export interface Reply {
  action: string
  child: Claim
}
function valid(c: Claim) {
  requireThat(['HEN_WIN', 'FOX_WIN', 'DRAW'].includes(c.outcome), 'Invalid outcome')
  for (const d of [c.rank, c.dtm])
    requireThat(
      c.outcome === 'DRAW' ? d === null : d !== null && Number.isSafeInteger(d) && d >= 0,
      'Invalid rank or DTM',
    )
  requireThat(c.choice === null || typeof c.choice === 'string', 'Invalid strategy')
}
// All replies come from an independent complete expansion, never the claimed edges.
export function checkLocal(
  c: Claim,
  turn: Side,
  end: { outcome: Outcome; reason: string } | null,
  replies: Reply[],
) {
  valid(c)
  if (end) {
    requireThat(
      !replies.length &&
        c.outcome === end.outcome &&
        c.reason === end.reason &&
        c.choice === null &&
        c.rank === 0 &&
        c.dtm === 0,
      'Incorrect terminal',
    )
    return
  }
  requireThat(c.reason === null && replies.length, 'Missing live actions')
  const own = turn === 'hens' ? 'HEN_WIN' : 'FOX_WIN'
  const chosen = replies.find((x) => x.action === c.choice)?.child
  requireThat(chosen && chosen.outcome === c.outcome, 'Illegal or unsafe choice')
  if (c.outcome === 'DRAW') {
    requireThat(!replies.some((x) => x.child.outcome === own), 'Draw has a winning exit')
  } else {
    const winning = c.outcome === own
    const allowed = winning ? replies.filter((x) => x.child.outcome === own) : replies
    requireThat(
      allowed.every((x) => x.child.outcome === c.outcome && x.child.dtm !== null),
      'Uncovered opposing reply',
    )
    const distances = allowed.map((x) => x.child.dtm!)
    const best = winning ? Math.min(...distances) : Math.max(...distances)
    requireThat(chosen.rank !== null && chosen.rank < c.rank!, 'Strategy does not descend')
    if (!winning)
      requireThat(
        allowed.every((x) => x.child.rank !== null && x.child.rank < c.rank!),
        'Reply does not descend',
      )
    requireThat(chosen.dtm === best && c.dtm === best + 1, 'Incorrect distance or policy')
  }
  // For each player P the non-loss set is draw union P-win. At a protected
  // decision follow the certified move. On the other turn check every reply.
  for (const protectedSide of ['HEN_WIN', 'FOX_WIN'] as const) {
    const safe = (p: Claim) => p.outcome === 'DRAW' || p.outcome === protectedSide
    if (!safe(c)) continue
    requireThat(
      own === protectedSide ? safe(chosen) : replies.every((x) => safe(x.child)),
      'Unsafe opponent exit',
    )
  }
}
export function verifyEdges(row: ProofRow, replies: Reply[]) {
  requireThat(
    Array.isArray(row.edges) && row.edges.length === replies.length,
    'Incomplete edge manifest',
  )
  const legal = new Map(replies.map((x) => [x.action, x.child.key]))
  requireThat(legal.size === replies.length, 'Ambiguous action')
  for (const pair of row.edges) {
    requireThat(
      Array.isArray(pair) &&
        pair.length === 2 &&
        typeof pair[1] === 'string' &&
        legal.get(pair[0]) === pair[1],
      'Illegal edge or wrong successor',
    )
    legal.delete(pair[0])
  }
  requireThat(!legal.size, 'Missing action')
}
export interface Verified {
  readonly variant: Variant
  readonly size: number
  readonly actions: number
  readonly exits: number
  readonly boundaryStates: number
  readonly lookup: (key: string) => Readonly<Claim> | undefined
  readonly replies: (key: string) => Reply[]
  readonly keys: () => IterableIterator<string>
}
const inputs = new WeakMap<Verified, { bytes: number; lower?: Verified }>()
export const exactInputs = (h: Verified) => inputs.get(h)
const approvals = new WeakSet<Verified>()
export function approved(t: Verified) {
  return approvals.has(t)
}
export function requireRoot(t: Verified, key: string, outcome?: Outcome) {
  const c = t.lookup(key)
  requireThat(approved(t) && c && (!outcome || c.outcome === outcome), 'Unproved root')
  return c
}
function asTerminal(p: ref.Board, v: Variant) {
  const a = ref.analyze(p, rules(v))
  requireThat(
    a.result?.reason === 'too-few-hens' && a.result.winner === 'foxes' && a.moves.length === 0,
    'Unresolved boundary',
  )
  return { outcome: 'FOX_WIN' as const, reason: a.result.reason }
}
function checkFields(c: Claim, proof: boolean) {
  const fields = ['key', 'outcome', 'rank', 'dtm', 'reason', 'choice']
  if (proof) fields.push('edges')
  requireThat(c && Object.keys(c).sort().join(',') === fields.sort().join(','), 'Malformed entry')
  valid(c)
}
// String input prevents mutation between incremental validation steps.
export function* check(
  text: string,
  v: Variant,
  compact: boolean,
  lower?: Verified,
): Generator<number, Verified> {
  if (lower)
    requireThat(
      compact && approved(lower) && lower.variant === v && lower.size === 19320,
      'Invalid lower proof',
    )
  const expected = header(v, compact, !!lower)
  const file: Certificate | TableFile = JSON.parse(text)
  requireThat(
    JSON.stringify(file.header) === JSON.stringify(expected),
    'Incompatible header or dependency',
  )
  requireThat(
    Array.isArray(file.entries) && file.entries.length === expected.domain.states,
    'Wrong coverage',
  )
  requireThat('exits' in file !== compact && format(file) === text, 'Malformed or noncanonical document')
  const r = rules(v),
    rows = new Map<string, Claim>(),
    external = new Map<string, Claim>()
  let fixed = 0,
    actions = 0,
    exits = 0
  for (const item of file.entries) {
    if (rows.size % 2048 === 0) yield rows.size
    let c: Claim
    if (Array.isArray(item)) {
      requireThat(compact && item.length === 4, 'Invalid compact entry')
      const [key, outcome, dtm, choice] = item
      c = { key, outcome, rank: dtm, dtm, reason: null, choice }
      valid(c)
    } else {
      requireThat(!compact, 'Expected compact entry')
      checkFields(item, true)
      c = item
    }
    const p = decode(c.key)
    const hens = ref.ids.filter((i) => p.cells[i] === 'H')
    requireThat(
      hens.length === 9 && hens.reduce((s, i) => s + 1 + ref.rank[i], 0) === expected.domain.phi,
      'Outside domain',
    )
    requireThat(!rows.has(c.key), 'Duplicate state')
    if (encode(p, true) === c.key) fixed++
    rows.set(c.key, c)
  }
  // Every row is in-domain. Independent count proves surjectivity.
  requireThat(
    rows.size === (lower ? 3 * 35 + 21 * 7 : (7 * 6 * 5) / 6) * ((24 * 23) / 2) * 2 &&
      (rows.size + fixed) / 2 === expected.domain.orbits,
    'Incomplete domain',
  )
  if ('exits' in file) {
    requireThat(Array.isArray(file.exits), 'Missing boundary')
    for (const c of file.exits) {
      checkFields(c, false)
      const p = decode(c.key)
      requireThat(!external.has(c.key), 'Duplicate external state')
      checkLocal(c, p.turn, asTerminal(p, v), [])
      external.set(c.key, c)
    }
  }
  const used = new Set<string>()
  const lowerTargets = new Set<string>()
  const expand = (p: ref.Board, moves: ReturnType<typeof ref.analyze>['moves'], checking: boolean) => {
    return moves.map((m) => {
      const next = ref.replay(p, m),
        key = encode(next)
      let child = rows.get(key)
      if (!child) {
        if (checking) exits++
        const verifiedChild = lower?.lookup(key)
        if (verifiedChild) {
          requireThat(!m.captures.length && p.turn === 'hens', 'Bad lower move')
          if (checking) lowerTargets.add(key)
          return { action: code(m), child: verifiedChild }
        }
        child = external.get(key)
        if (!child && checking && compact) {
          const t = asTerminal(next, v)
          child = Object.freeze({ ...t, key, dtm: 0, rank: 0, choice: null })
          external.set(key, child)
        }
        requireThat(
          child && child.reason === 'too-few-hens' && m.captures.length === 1 && next.turn === 'hens',
          'Unresolved external successor',
        )
        if (checking) used.add(key)
      }
      return { action: code(m), child }
    })
  }
  let i = 0
  for (const c of rows.values()) {
    if (i++ % 512 === 0) yield i
    const p = decode(c.key),
      { result, moves } = ref.analyze(p, r)
    const end = result
      ? {
          outcome: result.winner === 'hens' ? ('HEN_WIN' as const) : ('FOX_WIN' as const),
          reason: result.reason,
        }
      : null
    if (compact) c.reason = end?.reason ?? null
    const replies = expand(p, moves, true)
    actions += moves.length
    if (!compact) verifyEdges(c as ProofRow, replies)
    checkLocal(c, p.turn, end, replies)
    if (v !== 'D') requireThat(c.outcome !== 'DRAW', 'Acyclic draw')
    const mirror = encode(p, true),
      mate = rows.get(mirror)
    requireThat(mate && mate.outcome === c.outcome && mate.dtm === c.dtm, 'Reflection mismatch')
    if (c.choice !== null && mirror !== c.key) {
      const selected = moves.find((m) => code(m) === c.choice)!
      requireThat(mate.choice === code(selected, ref.reflect), 'Strategy orientation mismatch')
    }
  }
  requireThat(
    used.size === external.size && (lower ? lowerTargets.size > 0 : exits === 1320),
    'Boundary coverage',
  )
  for (const c of rows.values()) Object.freeze(c)
  for (const c of external.values()) Object.freeze(c)
  const table: Verified = Object.freeze({
    variant: v,
    size: rows.size,
    actions,
    exits,
    boundaryStates: used.size + lowerTargets.size,
    lookup: (k: string) => rows.get(k) ?? lower?.lookup(k),
    keys: () => rows.keys(),
    replies: (k: string) => {
      if (!rows.has(k) && lower) return lower.replies(k)
      requireThat(rows.has(k), 'Not covered')
      const p = decode(k)
      return expand(p, ref.analyze(p, r).moves, false)
    },
  })
  inputs.set(table, Object.freeze({ bytes: new TextEncoder().encode(text).length, lower }))
  approvals.add(table)
  return table
}
export function verify(text: string, v: Variant, compact = false, guard = () => {}, lower?: Verified) {
  const it = check(text, v, compact, lower)
  for (;;) {
    const x = it.next()
    if (x.done) return x.value
    guard()
  }
}
export function identify(text: string): Variant {
  const id = JSON.parse(text)?.header?.rules
  const found = (Object.keys(ids) as Variant[]).find((k) => ids[k] === id)
  if (!found) throw Error('Unknown rules')
  return found
}
