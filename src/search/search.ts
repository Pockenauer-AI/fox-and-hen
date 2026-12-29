import { inspector, raw as packedId } from '../perf/moves.ts'
import { count } from '../engine/index.ts'
import { compatible, exactValue } from '../integration/play.ts'
import {
  applyMove,
  inspect,
  mirrorId,
  nodes,
  positionKey,
  type GameState,
  type Rules,
  type Move,
} from '../engine/index.ts'
import { descend, placement, rankTransfers, relevant, searchTransition } from '../engine/repetition.ts'
import { serializeState } from '../engine/state.ts'
import { approved } from '../exact/check.ts'
import { code, variant, win, type Claim, type Outcome } from '../exact/schema.ts'
import { seededRandom } from '../agents/Agent.ts'
import { bound, decisive, estimate, evaluator, models, normalize, type Model } from './model.ts'
import { Cache, identity } from './table.ts'
import {
  settings,
  counters,
  type Action,
  type End,
  type Iteration,
  type Line,
  type Options,
  type Reason,
} from './config.ts'

type Board = { s: GameState; a: ReturnType<typeof inspect>; claim?: Readonly<Claim>; value?: number }
type Edge = { move: Move; child?: Board; priority: number; alias?: Move }
function reflect(m: Move): Move {
  const flip = (i: number) => mirrorId[i]
  return { from: flip(m.from), path: m.path.map(flip), captures: m.captures.map(flip) }
}
const interrupt = Symbol('interrupt')
const negative = -Infinity,
  positive = Infinity
const line = (score: number, end: End, pv: Move[] = []): Line => ({ score, pv, end })
function outcome(b: Board): Outcome | undefined {
  const w = b.a.result?.winner
  return w ? (w === 'draw' ? 'DRAW' : win(w)) : b.claim?.outcome
}
function replay(s: GameState, r: Rules, pv: Move[]) {
  for (const m of pv) s = applyMove(s, m, r)
  return positionKey(s)
}
export function search(root: GameState, r: Rules, options: Options = {}) {
  const start = performance.now(),
    c = settings(options),
    table = options.table,
    regional = options.regional
  if (regional) {
    compatible(regional, root, r)
    if (!regional.foldable) c.symmetry = c.rootSymmetry = false
  }
  const repeat = r.threefold && r.sideways === 'all' && r.mandatoryCapture && r.mandatoryContinuation
  const transfer = options.transfer
  if (transfer) {
    if (!repeat || !root.visits) throw Error('Expected R context')
    compatible(transfer, placement(root), { ...r, threefold: false })
  }
  if (repeat) {
    root = relevant(root)
    c.symmetry = c.rootSymmetry = false
  }
  const v = variant(r)
  const tuning = options.tuning,
    counters11 = { research: 0, retries: 0, gated: 0, grouped: 0 }
  if (tuning && !v && !repeat) throw Error('Unsupported search context')
  const packed = tuning?.packed && (v || repeat) ? inspector(v ?? 'D') : undefined
  const advance = repeat && packed ? searchTransition(root) : descend
  if (table && (!approved(table) || table.variant !== v))
    throw Error('Missing verification or incompatible rules')
  const rng = seededRandom(c.seed),
    stats = counters(),
    iterations: Iteration[] = []
  let reason: Reason = 'depth',
    interrupted: number | null = null,
    age = 0
  const initial = inspect(root, r)
  const claim =
    v && !initial.result
      ? (table?.lookup(positionKey(root)) ?? (regional ? exactValue(regional, root, true) : undefined))
      : undefined
  const first: Board = { s: root, a: initial, claim }
  const proof = outcome(first)
  const rootMove = claim?.choice ? initial.moves.find((m) => code(m) === claim.choice) : undefined
  if (claim && !rootMove) throw Error('Missing certified action')
  let fallback = initial.moves[0] as Move | undefined
  if (c.seeded && initial.moves.length)
    fallback = initial.moves[Math.floor(rng() * initial.moves.length)]
  function result() {
    const last = iterations.at(-1),
      elapsed = performance.now() - start
    const pv = rootMove ? [rootMove] : (last?.pv ?? [])
    const source = initial.result
      ? ('terminal' as const)
      : claim
        ? ('verified' as const)
        : last
          ? ('finite' as const)
          : ('unresolved' as const)
    return {
      source,
      reason,
      interrupted,
      depth: last?.depth ?? 0,
      score: proof ? decisive(proof, claim ? claim.dtm : 0, 0) : (last?.score ?? null),
      bound: proof ? ('EXACT' as const) : (last?.bound ?? null),
      outcome: proof,
      dtm: claim ? claim.dtm : initial.result && proof !== 'DRAW' ? 0 : null,
      move: pv[0] ?? fallback,
      pv,
      end: claim ? 'verified' : initial.result ? 'terminal' : (last?.end ?? 'unresolved'),
      pvKey: replay(root, r, pv),
      actions: last?.actions ?? [],
      iterations,
      tuning: counters11,
      stats,
      ms: elapsed,
      nps: elapsed ? (stats.nodes * 1000) / elapsed : 0,
      settings: c,
      table: !!table || !!regional || !!transfer,
      regionalSources: regional?.ids,
      regionalRoot: regional && !initial.result ? regional.explain(positionKey(root)) : undefined,
    }
  }
  if (proof) {
    stats.nodes = 1
    if (claim) {
      stats.tableHits = stats.tableProbes = 1
      stats.tableByPly[0] = 1
      reason = 'verified'
    } else {
      stats.terminal = 1
      reason = 'terminal'
    }
    return result()
  }
  if (!v && !repeat) {
    reason = 'unsupported'
    return result()
  }
  const leaf = evaluator(c.leaf)
  const profile =
    c.order === 'combined'
      ? c.orderingModel
      : models.includes(c.order as Model)
        ? (c.order as Model)
        : undefined
  const order = profile === c.leaf ? leaf : profile ? evaluator(profile) : undefined
  const cache = new Cache(c.capacity, c.cache, tuning?.buckets)
  const path: number[] = [],
    history = new Map<string, number>(),
    killers: string[][] = []
  const combined = c.order === 'combined'
  let previous: Iteration | undefined,
    actions: Action[] = []
  const stop = (why: Reason): never => {
    reason = why
    throw interrupt
  }
  function poll() {
    if (options.signal?.aborted) stop('cancelled')
    if (c.timeMs && performance.now() - start >= c.timeMs) stop('time')
  }
  function generate(s: GameState): Board {
    const plain = s.visits ? placement(s) : s
    let a: ReturnType<typeof inspect> = packed ? packed(packedId(plain)) : inspect(s, r)
    if (packed && !a.result && s.visits && s.visits[positionKey(s)] >= 3)
      a = { result: { winner: 'draw', reason: 'threefold' }, moves: [] }
    if (packed) poll()
    stats.generated += a.moves.length
    const gated =
      tuning?.tableMaterialCeiling !== undefined && count(s.hens) > tuning.tableMaterialCeiling
    if (gated) counters11.gated++
    let claim =
      !a.result && !gated
        ? (table?.lookup(positionKey(s)) ?? (regional ? exactValue(regional, s) : undefined))
        : undefined
    if (!a.result && !gated && (table || regional || transfer)) stats.tableProbes++
    if (transfer && !a.result && !gated) {
      const d = exactValue(transfer, plain)
      if (d && (d.outcome === 'DRAW' || rankTransfers(s))) claim = d
    }
    return { s, a, claim }
  }
  function child(s: GameState, e: Edge) {
    if (!e.child) {
      stats.transitions++
      e.child = generate(advance(s, e.move))
    }
    return e.child
  }
  function unstable(b: Board, edges: Edge[]) {
    if (tuning?.extend?.(b.s)) return true
    const capture = !!edges[0].move.captures.length
    if (c.extension === 'captures') return capture
    if (c.extension === 'forced') return edges.length === 1
    if (c.extension !== 'unstable') return false
    if (capture || edges.length === 1) return true
    if (b.s.turn === 'foxes') return false
    // Immediate wins or a position where every option loses material on the reply.
    let allDanger = true
    for (const e of edges) {
      poll()
      const reply = child(b.s, e).a
      if (reply.result?.winner === 'hens') return true
      if (!reply.moves[0]?.captures.length) allDanger = false
    }
    return allDanger
  }
  function maxPriority(
    m: Move,
    to: (typeof nodes)[number],
    from: (typeof nodes)[number],
    sign: number,
    state: GameState,
  ) {
    if (m.captures.length)
      return count(state.hens) - m.captures.length < 9 ? 2000000 : m.captures.length * 35 + to.y * 3
    if (sign === 1)
      return (+to.house - +from.house) * 80 + (from.y - to.y) * 25 - Math.abs(3 - to.x) * 4
    return (3 - Math.abs(3 - to.x)) * 5 + to.y * 4
  }
  function arrange(
    b: Board,
    edges: Edge[],
    ply: number,
    tt: string | undefined,
    pv: Move | undefined,
    flip: boolean,
  ) {
    if (edges.length < 2) return
    const t = performance.now(),
      sign = b.s.turn === 'hens' ? 1 : -1
    const pvId = pv && code(pv)
    for (const edge of edges) {
      const m = edge.move
      let priority = 0
      if (c.order === 'random') priority = rng()
      if (tuning?.staged) {
        const to = nodes[m.path.at(-1)!],
          from = nodes[m.from]
        priority = maxPriority(m, to, from, sign, b.s)
        if (!ply && tuning.recent?.length) {
          const k = positionKey(descend(b.s, m))
          if (tuning.recent.includes(k)) priority -= 65
        }
      } else if (order || c.order === 'tactical') {
        poll()
        const next = child(b.s, edge),
          w = outcome(next)
        if (w) priority = sign * decisive(w, next.claim ? next.claim.dtm : 0, ply + 1)
        else if (order) {
          stats.orderingScores++
          stats.staticCalls++
          const value = estimate(order, next.s, r, next.a.moves)
          if (order === leaf && !tuning?.evaluate) next.value = value
          priority = sign * value
        } else {
          const danger = next.a.moves.reduce((n, x) => Math.max(n, x.captures.length), 0)
          priority =
            m.captures.length * 1000 -
            danger * 500 +
            (sign === 1
              ? Number(nodes[m.path[0]].house) * 40 + nodes[m.from].y - nodes[m.path[0]].y
              : 0) -
            next.a.moves.length
        }
      }
      if (combined || c.order === 'tt' || c.order === 'pv') {
        const id = code(m)
        if (combined) {
          if (c.history) priority += Math.min(80, history.get(b.s.turn + id) ?? 0)
          if (c.killers && killers[ply]?.includes(id)) priority += 120
          if (!ply && previous) {
            const rank = previous.actions.findIndex((a) => code(a.move) === id)
            if (rank >= 0) priority += 1 / (1 + rank)
          }
        }
        if ((combined || c.order === 'tt') && tt && code(m, flip ? mirrorId : undefined) === tt) {
          priority += 3000000
          stats.hints++
        }
        if ((combined || c.order === 'pv') && id === pvId) priority += 6000000
      }
      edge.priority = priority + (tuning?.prioritize?.(b.s, m, ply) ?? 0)
    }
    edges.sort((a, b) => b.priority - a.priority)
    stats.orderingMs += performance.now() - t
  }
  // Exact, bounded interning. Eviction can only lose hits, IDs never recycle.
  const contexts = new Map<string, number>()
  let contextId = 0
  function historyKey(s: GameState, raw: number) {
    if (!s.visits || !c.capacity) return raw
    const id = serializeState(s)
    const known = contexts.get(id)
    if (known !== undefined) return known
    if (contexts.size >= c.capacity) contexts.clear()
    contexts.set(id, --contextId)
    return contextId
  }
  function visit(
    b: Board,
    d: number,
    q: number,
    ply: number,
    alpha: number,
    beta: number,
    onPv: boolean,
  ): Line {
    poll()
    if (stats.nodes >= c.nodes) stop('nodes')
    if (ply > age && stats.qNodes >= c.qNodes) stop('qNodes')
    stats.nodes++
    if (ply > age) stats.qNodes++
    stats.maxPly = Math.max(stats.maxPly, ply)
    const w = outcome(b)
    if (w) {
      if (b.claim) {
        stats.tableHits++
        stats.tableByPly[ply] = (stats.tableByPly[ply] ?? 0) + 1
        if (!stats.firstTableWin && w === win(root.turn)) stats.firstTableWin = stats.nodes
      } else {
        stats.terminal++
        if (!stats.firstWin && w === win(root.turn)) stats.firstWin = stats.nodes
      }
      return line(decisive(w, b.claim ? b.claim.dtm : 0, ply), b.claim ? 'verified' : 'terminal')
    }
    const s = b.s,
      max = s.turn === 'hens',
      a0 = alpha,
      b0 = beta
    const {
      key: boardKey,
      raw,
      self,
      flip,
    } = identity(repeat ? placement(s) : s, c.symmetry || (!ply && c.rootSymmetry))
    const key = historyKey(s, boardKey)
    if (flip) stats.reflected++
    path.length = ply
    if (path.includes(raw)) stats.repeats++
    path.push(raw)
    let hint: string | undefined
    if (ply && c.capacity) {
      stats.ttProbes++
      const hit = cache.get(key)
      if (hit) {
        stats.hits++
        hint = hit.move
        if (hit.depth === d && hit.q === q) {
          stats.compatible++
          const score = normalize(hit.score, -ply)
          if (hit.bound === 'EXACT' || (hit.bound === 'LOWER' ? score >= beta : score <= alpha)) {
            stats.ttCuts++
            const move = hint && b.a.moves.find((m) => code(m, flip ? mirrorId : undefined) === hint)
            if (hint && !move) throw Error('Invalid transposition action')
            return line(score, 'cache', move ? [move] : [])
          }
        } else stats.otherDepth++
      }
    }
    function store(value: number, m?: Move) {
      if (ply && c.capacity)
        cache.put({
          key,
          depth: d,
          q,
          age,
          score: normalize(value, ply),
          bound: bound(value, a0, b0),
          move: m ? code(m, flip ? mirrorId : undefined) : '',
        })
    }
    let edges: Edge[] | undefined
    if (!d) {
      if (q) edges = b.a.moves.map((move) => ({ move, priority: 0 }))
      if (!edges || !unstable(b, edges)) {
        stats.leaves++
        if (b.value === undefined) {
          stats.staticCalls++
          b.value = tuning?.evaluate ? tuning.evaluate(s, b.a.moves) : estimate(leaf, s, r, b.a.moves)
          if (!Number.isFinite(b.value) || Math.abs(b.value) > 9000)
            throw Error('Invalid heuristic range')
        }
        store(b.value)
        return line(b.value, 'horizon')
      }
    }
    stats.expanded++
    edges ??= b.a.moves.map((move) => ({ move, priority: 0 }))
    if (edges.length === 1) stats.forced++
    if (!ply && c.rootSymmetry && self) {
      const representatives = new Map<string, Edge>()
      for (const e of edges) {
        const other = representatives.get(code(e.move, mirrorId))
        if (other) {
          other.alias = e.move
          stats.merged++
        } else representatives.set(code(e.move), e)
      }
      edges = [...representatives.values()]
    }
    if (!ply && c.seeded)
      for (let i = edges.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1))
        ;[edges[i], edges[j]] = [edges[j], edges[i]]
      }
    const pv = onPv ? previous?.pv[ply] : undefined
    arrange(b, edges, ply, hint, pv, flip)
    if (tuning?.group && ply && edges.length > 1 && edges[0].move.captures.length) {
      const ids = new Set<number>()
      edges = edges.filter((e) => {
        const k = packedId(placement(descend(s, e.move)))
        if (ids.has(k)) {
          counters11.grouped++
          return false
        }
        ids.add(k)
        return true
      })
    }
    let best: Line | undefined
    for (const [i, e] of edges.entries()) {
      poll()
      const before = stats.nodes,
        ex = stats.expanded,
        th = stats.hits,
        tb = stats.tableHits
      const m = e.move
      const lo = !ply && c.fullRoot ? negative : alpha,
        hi = !ply && c.fullRoot ? positive : beta
      if (!m.captures.length && (!max || nodes[m.from].y === nodes[m.path[0]].y)) stats.reversible++
      const next = child(s, e)
      const descend = (l: number, h: number) =>
        visit(next, Math.max(0, d - 1), d ? q : q - 1, ply + 1, l, h, !!pv && code(pv) === code(m))
      // Any scout improvement strictly inside the parent window needs a full re-search.
      const scout = tuning?.pvs && i > 0 && hi - lo > 0.0005 && !(c.fullRoot && !ply)
      let reply = scout ? (max ? descend(lo, lo + 0.0005) : descend(hi - 0.0005, hi)) : descend(lo, hi)
      if (scout && reply.score > lo && reply.score < hi) {
        counters11.research++
        reply = descend(lo, hi)
      }
      if (!ply) {
        const action: Action = {
          ...reply,
          pv: [m, ...reply.pv],
          move: m,
          bound: bound(reply.score, lo, hi),
          nodes: stats.nodes - before,
          expanded: stats.expanded - ex,
          hits: stats.hits - th,
          tableHits: stats.tableHits - tb,
          verified: next.claim?.outcome,
        }
        actions.push(action)
        if (e.alias)
          actions.push({
            ...action,
            move: e.alias,
            pv: action.pv.map(reflect),
            mirror: true,
            nodes: 0,
            expanded: 0,
            hits: 0,
            tableHits: 0,
          })
      }
      if (!best || (max ? reply.score > best.score : reply.score < best.score))
        best = line(reply.score, reply.end, [m, ...reply.pv])
      if (max) alpha = Math.max(alpha, best.score)
      else beta = Math.min(beta, best.score)
      if (alpha >= beta) {
        stats.cutoffs++
        stats.cutIndex += i + 1
        if (!i) stats.firstCuts++
        if (combined) {
          const id = code(m)
          if (c.killers)
            killers[ply] = [id, ...(killers[ply] ?? []).filter((x) => x !== id)].slice(0, 2)
          if (c.history) history.set(s.turn + id, (history.get(s.turn + id) ?? 0) + d * d)
        }
        break
      }
    }
    store(best!.score, best!.pv[0])
    return best!
  }
  for (age = c.iterative ? 1 : c.depth; age <= c.depth; age++) {
    const started = performance.now(),
      before = { ...stats, tableByPly: stats.tableByPly.slice() }
    actions = []
    try {
      stats.generated += initial.moves.length
      if (table || regional) stats.tableProbes++
      const retry = (l: number, h: number) =>
        visit(first, age, c.extension === 'none' ? 0 : c.extra, 0, l, h, true)
      const width = !c.fullRoot && !options.window && previous && tuning?.aspiration
      const center = previous?.score ?? 0
      let answer = width
        ? retry(center - width, center + width)
        : retry(options.window?.[0] ?? negative, options.window?.[1] ?? positive)
      if (width && Math.abs(answer.score - center) >= width) {
        counters11.retries++
        actions = []
        answer = retry(negative, positive)
      }
      const direction = root.turn === 'hens' ? 1 : -1
      actions.sort((a, b) => direction * (b.score - a.score))
      for (const a of actions) replay(root, r, a.pv)
      stats.collisions = cache.collisions
      stats.replacements = cache.replacements
      const work = counters()
      for (const k of Object.keys(work) as (keyof typeof work)[]) {
        if (k === 'tableByPly') work[k] = stats[k].map((n, i) => n - (before[k][i] ?? 0))
        else work[k] = k === 'maxPly' ? stats[k] : stats[k] - before[k]
      }
      previous = {
        ...answer,
        actions,
        depth: age,
        bound: bound(answer.score, options.window?.[0] ?? negative, options.window?.[1] ?? positive),
        work,
        ms: performance.now() - started,
      }
      iterations.push(previous)
      options.progress?.(structuredClone(previous))
    } catch (err) {
      if (err !== interrupt) throw err
      interrupted = age
      break
    }
  }
  stats.collisions = cache.collisions
  stats.replacements = cache.replacements
  return result()
}
export type SearchResult = ReturnType<typeof search>
