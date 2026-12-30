import { deserializeState, inspect, positionKey, serializeState, type GameState, type Move } from '../src/engine/index.ts'
import { playRules, relevant, rankTransfers, searchTransition, placement } from '../src/engine/repetition.ts'
import { board, generate, raw } from '../src/perf/moves.ts'
import { code } from '../src/exact/schema.ts'

export type Lookup = (key: number) => number
export type Candidate = { move: Move; upper: number; proof: Uint32Array }
// Every word gets a location and a parent. The root includes its visit
// exactly once in the reconstruction below (or twice for a double root).
// No partial certificate is admitted and no individual defense is evicted.
type Plan = {
  root: string
  keys: Float64Array
  parent: Uint16Array
  action: Uint16Array
  distance: Uint8Array
}
const invalid = (): never => { throw Error('Invalid winning certificate') }

// The portable kernel can propose a proof. It must cover every legal
// defense. All transitions and endpoints are replayed in the rules engine
// before a single suggestion can enter the worker's continuation cache.
export function certify(
  input: GameState,
  { move, upper, proof }: Candidate,
  until: number,
  lookup?: Lookup,
) {
  if (
    !move || !(proof instanceof Uint32Array) || !Number.isInteger(upper) ||
    upper <= 0 || upper > 31 || !proof.length || proof.length > 65528
  ) invalid()
  const s = relevant(input)
  const rules = playRules(s.visits ? 'R' : 'D')
  const transition = searchTransition(s)
  const path: Plan = {
    root: serializeState(s),
    keys: new Float64Array(proof.length),
    parent: new Uint16Array(proof.length),
    action: new Uint16Array(proof.length),
    distance: new Uint8Array(proof.length),
  }
  let cursor = 0, terminals = 0, defenses = 0, ranked = 0
  function check(state: GameState, ply: number, prev: number): number {
    if (cursor >= proof.length || ply > upper) invalid()
    if ((cursor & 7) === 0 && performance.now() >= until) throw Error('Certificate expired')
    const index = cursor, word = proof[cursor++]
    const { moves, result } = inspect(state, rules)
    if (result) {
      if (!ply || word !== 0xffffffff || result.winner !== s.turn) invalid()
      terminals++
      return 0
    }
    if (ply === upper) invalid()
    const k = raw(placement(state))
    if (word >>> 30 === 1) {
      const b = word - 0x40000000
      if (
        !ply || !lookup || !rankTransfers(state) || b <= 1 || b > 255 ||
        b !== lookup(k) || (b >= 128) !== (s.turn === 'foxes')
      ) invalid()
      const d = b - (b >= 128 ? 128 : 2)
      if (d <= 0 || d + ply > upper) invalid()
      ranked++
      return d
    }
    path.keys[index] = k
    path.parent[index] = prev
    const order: Move[] = []
    if (generate(k, 'D', order) || order.length !== moves.length) invalid()
    const legal = new Map(moves.map(m => [code(m), m]))
    if (legal.size !== moves.length) invalid()
    if (state.turn === s.turn) {
      const id = order[word] ? code(order[word]) : invalid()
      const m = legal.get(id) ?? invalid()
      if (ply === 0 && id !== code(move)) invalid()
      const distance = 1 + check(transition(state, m), ply + 1, index)
      path.distance[index] = distance
      path.action[index] = word
      return distance
    }
    if (word !== 0x80000000 + moves.length) invalid()
    defenses += moves.length
    let worst = 0
    for (const a of order) {
      const id = code(a)
      const m = legal.get(id) ?? invalid()
      legal.delete(id)
      worst = Math.max(worst, check(transition(state, m), ply + 1, index))
    }
    if (legal.size) invalid()
    return 1 + worst
  }
  const actual = check(s, 0, 0)
  if (cursor !== proof.length || actual > upper || performance.now() >= until) invalid()
  return { move, upper: actual, terminals, defenses, ranked, visits: cursor, path }
}

// Recover the exact physical history by adding the branch since the
// proof root. Material and total hen rank never increase, so relevance
// filtering once at the end yields the same multiset as at every step.
// A reflected placement is never substituted for a physical visit.
function applies(s: GameState, key: string, root: GameState, p: Plan, i: number) {
  if (!!s.visits !== !!root.visits) return false
  if (!s.visits) return true
  const visits = { ...root.visits }
  for (let j = i; j; j = p.parent[j]) {
    const k = positionKey(board(p.keys[j]))
    visits[k] = (visits[k] ?? 0) + 1
  }
  return serializeState(relevant({ ...placement(s), visits })) === key
}

export function continuations() {
  const cache: Plan[] = []
  const size = (p: Plan) => p.keys.byteLength + p.parent.byteLength + p.action.byteLength +
    p.distance.byteLength + 2 * p.root.length + 512
  let used = 0
  function insert(plan: Plan) {
    // At most 65,528 words at 13 bytes each and 513 prior keys.
    // Evict old certificates as a unit. Retain the newest in full.
    const bytes = size(plan)
    const limit = 4 * 1024 * 1024
    if (bytes > limit) invalid()
    while (used + bytes > limit || cache.length >= 24) used -= size(cache.shift()!)
    cache.push(plan)
    used += bytes
  }
  function find(input: GameState, moves: readonly Move[]) {
    if (!cache.length) return
    const k = raw(placement(input)), s = relevant(input)
    const key = serializeState(s)
    let upper = Infinity, pick = -1
    for (let j = cache.length - 1; j >= 0; j--) {
      const p = cache[j]
      let root: GameState | undefined
      for (let i = p.keys.indexOf(k); i >= 0; i = p.keys.indexOf(k, i + 1)) {
        const d = p.distance[i]
        if (!d || d >= upper) continue
        root ??= deserializeState(p.root)
        if (!applies(s, key, root, p, i)) continue
        upper = d
        pick = p.action[i]
      }
    }
    if (pick < 0) return
    const order: Move[] = []
    if (generate(k, 'D', order) || !order[pick]) return
    const id = code(order[pick])
    const move = moves.find(m => code(m) === id)
    if (move) return { move, upper }
  }
  return { find, insert, bytes: () => used }
}
