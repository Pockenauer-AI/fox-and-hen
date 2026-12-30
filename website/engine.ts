import {
  inspect,
  applyMove,
  startPosition,
  positionKey,
  count,
  type Move,
  type GameState,
  type Side,
} from '../src/engine/index.ts'
import { win, code, type Outcome } from '../src/exact/schema.ts'
import { playRules as rules } from '../src/engine/repetition.ts'
import { placement, relevant, rankTransfers } from '../src/engine/repetition.ts'
import { raw } from '../src/perf/moves.ts'
import { seededRandom } from '../src/agents/Agent.ts'
import { advanceGenerated } from '../src/engine/transition.ts'
import { search } from '../src/search/search.ts'
import type { Iteration } from '../src/search/config.ts'
import { compile as h7 } from '../reinforcement/model.ts'
import { compile as h6 } from '../learning/h6.ts'
import { compileValue, memoValue } from './h8.ts'
import { evidence, bookEntry, json, resident, valueWeights } from './evidence.ts'
import { finishes } from './plans.ts'
import { attack, protectHens } from './aggressive.ts'
import { foxWin, houseWin } from './tactics.ts'
import { masterPolicy, searchPlan } from './master.ts'
import { denseRank } from './dense-rank.ts'
import { cached, portable, discard, type Kernel, type Iteration as PortableIteration } from './portable.ts'
import { release } from './release.ts'
import {
  strengthPolicy,
  clocks,
  type Decision,
  type Line,
  type Job,
  type SourceState,
} from './protocol.ts'

let value: ReturnType<typeof compileValue> | undefined
let net: ReturnType<typeof h7> | undefined, specialist: ReturnType<typeof h6> | undefined
type ExactLine = Line & { outcome: Outcome; dtm: number | null }
export function rank(side: Side, a: ExactLine, b: ExactLine) {
  const order = (x: ExactLine) => (x.outcome === win(side) ? -1 : x.outcome === 'DRAW' ? 0 : 1)
  return order(a) - order(b) || order(a) * ((b.dtm ?? 0) - (a.dtm ?? 0))
}
export function ranked(iteration: Iteration, side: Side): Line[] {
  const direction = side === 'hens' ? -1 : 1,
    first = code(iteration.pv[0])
  return iteration.actions
    .filter((a) => a.bound === 'EXACT')
    .sort(
      (a, b) =>
        direction * (a.score - b.score) ||
        Number(code(b.move) === first) - Number(code(a.move) === first),
    )
    .map(({ move, pv, score }) => ({ move, pv, score }))
}
const match = (moves: readonly Move[], action: string) => {
  const m = moves.find((m) => code(m) === action)
  if (!m) throw Error('Policy mismatch')
  return m
}
const direct = (move: Move) => ({ move, pv: [move], lines: [{ move, pv: [move] }] })
async function before<T>(until: number, task: Promise<T>): Promise<T> {
  if (!Number.isFinite(until)) return task
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      task,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Error('Optional asset timeout')), Math.max(0, until - performance.now()))
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}
export async function decide(
  j: Job,
  notice: (s: SourceState) => void = () => {},
  partial?: (d: Decision) => void,
  deadline = Infinity,
): Promise<Decision> {
  const start = performance.now(),
    v = j.variant,
    r = rules(v)
  if (!!j.state.visits !== r.threefold) throw Error('Mismatched history')
  const s = r.threefold ? relevant(j.state) : startPosition(j.state, r),
    root = positionKey(s),
    { moves, result } = inspect(s, r),
    side = s.turn
  let historyLimited = false
  let limited = false,
    source: SourceState = 'notRequested'
  const finish = (
    assurance: Decision['assurance'],
    engine: string,
    fields: Partial<Decision> = {},
  ): Decision => ({
    assurance,
    engine,
    lines: [],
    pv: [],
    depth: 0,
    visits: 0,
    hits: 0,
    source,
    limited,
    historyLimited,
    ...fields,
    elapsed: performance.now() - start,
  })
  if (result)
    return finish('exact', 'rules', {
      outcome: result.winner === 'draw' ? 'DRAW' : win(result.winner),
      dtm: result.winner === 'draw' ? null : 0,
    })
  const level = j.level ?? 'expert'
  const master = j.kind === 'move' && level === 'master'
  if (master) deadline = Math.min(deadline, start + clocks.master - 115)
  const assetsUntil = Math.min(deadline - 420, start + 1050)
  const optional = <T>(task: Promise<T>) => before(Number.isFinite(deadline) ? assetsUntil : Infinity, task)
  const { assisted, random, simple: weak, depth } = strengthPolicy(j)
  const seed = j.seed ?? Math.floor(Math.random() * 2 ** 32),
    rng = seededRandom(seed)
  const playing = j.kind === 'move' && j.engine !== 'certified'
  const method = 'initiative'
  if (playing && side === 'foxes' && moves[0]?.captures.length) {
    const remaining = count(s.hens)
    const mate = moves.find((m) => remaining - m.captures.length < 9)
    if (mate) {
      if (!assisted) return finish('simple', 'rules', { ...direct(mate), practical: method })
      return finish('exact', 'rules', {
        ...direct(mate), outcome: 'FOX_WIN', dtm: 1, proof: 'rules', practical: method,
      })
    }
  }
  const ms = Math.min(master ? clocks.master : 30000, Math.max(1, Math.floor(j.ms ?? clocks[level])))
  let spent = 0
  const children = moves.map((m) => advanceGenerated(s, m))
  if (playing) {
    const wins = children.findIndex((b) => inspect(b, r).result?.winner === side)
    if (wins >= 0 && !assisted)
      return finish('simple', 'rules', { ...direct(moves[wins]), practical: method })
    if (random) {
      const active = moves.filter((_, i) => !inspect(children[i], r).result)
      const list = active.length ? active : moves
      return finish('simple', 'random', {
        ...direct(list[Math.floor(rng() * list.length)]),
        practical: method,
      })
    }
  }
  let table: Awaited<ReturnType<typeof evidence>>['table']
  let broken = false
  const history = j.recent?.slice(-8) ?? []
  const normalMaster = master && playing && (v === 'R' || v === 'D') &&
    j.nodes === undefined && ms === clocks.master
  const plan = searchPlan[side]
  const accelerated = normalMaster && v === 'R' ? plan.mode : null
  const eligible = normalMaster && moves.length <= 2048 &&
    (!s.visits || Object.keys(s.visits).length <= 513)
  let declined = false
  async function getKernel(): Promise<Kernel | undefined> {
    if (!eligible || declined) return
    const warm = cached()
    if (warm) return warm
    if (performance.now() + 8 >= assetsUntil) {
      declined = true
      return
    }
    try {
      return await optional(portable())
    } catch {
      declined = true
      return
    }
  }
  const byte = (k: number) => {
    const z = table?.lookup(k)
    if (!z) return 0
    if (z.label === 'DRAW') return 1
    return z.dtm == null ? 0 : (z.label === 'FOX_WIN' ? 128 : 2) + z.dtm
  }
  // Keep the entire original winning response ready. A shorter line can
  // replace it only after independent, complete certificate verification.
  async function bounded(existing?: Decision) {
    let best = existing
    if (!eligible || !masterPolicy.proofs || broken || (best?.upper ?? Infinity) <= 3) return best
    const kernel = await getKernel()
    if (!kernel) return best
    const pick = (z: {move: Move; upper: number; visits?: number; hits?: number}) => {
      if (z.upper < (best?.upper ?? Infinity)) {
        best = finish('winning', 'rules', {
          ...direct(z.move), proof: 'rules', upper: z.upper, outcome: win(side),
          visits: z.visits ?? 0, hits: z.hits ?? 0, practical: method,
        })
      }
    }
    const saved = kernel.recall(s, moves)
    if (saved) pick(saved)
    const limit = Math.min(15, (best?.upper ?? 16) - 1)
    if (limit <= 2 || performance.now() + 20 >= deadline) return best
    if (best) partial?.(best)
    const t = performance.now()
    const until = Math.min(deadline - 20, t + (best ? 110 : side === 'hens' ? 50 : 96))
    const verifyUntil = Math.min(deadline - 6, until + 68)
    try {
      const z = kernel.prove(s, moves, {
        nodes: 290000, depth: limit, until, verifyUntil, lookup: table ? byte : undefined,
      })
      if (z) pick(z)
    } catch {
      if (performance.now() < verifyUntil) {
        declined = true
        discard()
      }
    }
    spent += performance.now() - t
    if (best) best.elapsed = performance.now() - start
    return best
  }
  function practical(d: Decision, solved = true): Decision {
    if (!playing || !d.move || d.outcome === win(side) || broken) return d
    const read = (b: GameState) => {
      const f = table?.lookup(raw(placement(b)))
      return f && (f.label === 'DRAW' || rankTransfers(relevant(b))) ? f : undefined
    }
    const until = Math.min(deadline, performance.now() + (solved ? Math.min(ms, 320) : Math.min(ms * 0.15, 40)))
    const guard = !solved && side === 'hens' && v === 'R' &&
      (level === 'intermediate' || level === 'hard' || level === 'expert')
    const pick = attack(s, r, moves, children, read, d, guard ? until - 3 : until, history, solved)
    const result = guard ? protectHens(s, r, moves, children, read, d, pick, history, until, deadline) : pick
    return { ...result, practical: method, elapsed: performance.now() - start }
  }
  if (assisted) {
    if (master && moves.length === 1 && j.engine !== 'certified' && j.ms === undefined)
      return finish('simple', 'forced', direct(moves[0]))
    const material = count(s.hens) <= 13 || children.some((b) => count(b.hens) <= 13)
    let support =
      v === 'D' || v === 'R'
        ? await optional(evidence(material, notice, [s, ...children])).catch(() =>
            resident(material, 'networkFailed'))
        : undefined
    // Retry a transient failure while there is still a usable asset window.
    // Searching to the end of the clock first would leave no recovery time.
    if (master && support?.failed === 'networkFailed' && performance.now() + 50 < assetsUntil)
      support = await optional(evidence(material, notice, [s, ...children])).catch(() =>
        resident(material, 'networkFailed'))
    table = support?.table
    const local = support?.local
    source = support?.failed ?? (support ? 'outside' : 'unsupportedRules')
    limited = !!support?.failed
    const base = table?.lookup(raw(placement(s)))
    // Broaden only the dense root check. Sparse strategies and search
    // probes cannot use this inference without a complete distance rank.
    const usable = rankTransfers(s) || (v === 'R' && denseRank(j.state, base, table?.lookup))
    const exact = usable ? base : undefined
    historyLimited =
      v === 'R' && !usable && !!(base || local?.(root)) && base?.label !== 'DRAW'
    const rootProof = table?.proof(raw(placement(s)))
    const fact = (b: GameState): { label: Outcome; dtm: number | null } | undefined => {
      const end = inspect(b, r).result
      if (end)
        return end.winner === 'draw'
          ? { label: 'DRAW' as const, dtm: null }
          : { label: win(end.winner), dtm: 0 }
      const f = table?.lookup(raw(placement(b)))
      // A strict rank-decreasing D edge cannot return to a double root
      // before reaching its terminal. Slower alternatives need a separate check.
      const descending =
        exact &&
        f?.label === exact.label &&
        f.dtm !== null &&
        exact.dtm !== null &&
        f.dtm < exact.dtm
      return f && (f.label === 'DRAW' || descending || rankTransfers(relevant(b))) ? f : undefined
    }
    const policy = rankTransfers(s) ? local?.(root) : undefined
    const lines: ExactLine[] = []
    for (const [i, b] of children.entries()) {
      const x = fact(b)
      if (x)
        lines.push({
          move: moves[i],
          pv: [moves[i]],
          outcome: x.label,
          dtm: x.dtm === null ? null : x.dtm + 1,
        })
    }
    lines.sort((a, b) => rank(side, a, b))
    const top = lines[0]
    const childProof = top && table?.proof(raw(placement(children[moves.indexOf(top.move)])))
    if (base?.label === 'DRAW' && top?.outcome === 'DRAW')
      return practical(
        finish('exact', 'D', {
          move: top.move,
          lines,
          pv: top.pv,
          outcome: 'DRAW',
          dtm: null,
          hits: 1,
          proof: rootProof,
          source: support?.failed ?? 'ready',
        }),
      )
    if (exact) {
      if (
        (lines.length === moves.length || exact.label === win(side)) &&
        top?.outcome === exact.label &&
        top.dtm === exact.dtm
      ) {
        return practical(
          finish('exact', 'D', {
            move: top.move,
            lines,
            pv: top.pv,
            outcome: top.outcome,
            dtm: top.dtm,
            proof: rootProof,
            hits: 1,
            source: support?.failed ?? 'ready',
          }),
        )
      }
      broken = true
      limited = true
      source = 'verificationFailed'
    }
    // Analysis retains the recorded witness when several full capture
    // paths finish in one turn. Live play already takes its first win.
    if (top?.outcome === win(side) && top.dtm === 1 && (playing || policy?.dtm !== 1))
      return finish('exact', 'rules', {
        ...direct(top.move),
        outcome: top.outcome,
        dtm: 1,
        proof: 'rules',
      })
    let bound: Decision | undefined
    const improve = (d: Decision) => {
      if ((d.upper ?? Infinity) < (bound?.upper ?? Infinity)) bound = d
    }
    if (policy && (policy.dtm !== null || s.visits?.[root] !== 2)) {
      const m = match(moves, policy.action)
      const d = finish(policy.dtm === null ? 'winning' : 'exact', 'D', {
        ...direct(m), outcome: 'FOX_WIN', dtm: policy.dtm, upper: policy.upper,
        proof: policy.source, hits: 1, source: support?.failed ?? 'ready',
      })
      if (policy.dtm !== null || side !== 'foxes') return practical(d)
      improve(d)
    }
    if (v === 'R') {
      const t = performance.now()
      const m = houseWin(s, moves, children, Math.min(deadline, t + Math.min(ms / 5, 25)))
      spent = performance.now() - t
      if (m)
        return finish('winning', 'rules', {
          ...direct(m),
          outcome: 'HEN_WIN',
          upper: 3,
          proof: 'rules',
        })
    }
    if (!broken && support) {
      if (side === 'foxes')
        for (const [i, b] of children.entries()) {
          const q = !inspect(b, r).result && rankTransfers(relevant(b)) && local?.(positionKey(b))
          if (q && (q.dtm !== null || b.visits?.[positionKey(b)] !== 2))
            improve(finish('winning', 'D', {
              ...direct(moves[i]),
              outcome: 'FOX_WIN',
              upper: q.upper + 1,
              hits: 1,
              proof: q.source,
            }))
        }
      if (top?.outcome === win(side))
        improve(finish('winning', 'D', {
          ...direct(top.move),
          outcome: top.outcome,
          upper: top.dtm!,
          proof: childProof,
          hits: 1,
        }))
      // These small local strategies supply upper bounds only. The D
      // proof decreases strictly all the way to a table or a terminal.
      if (playing && side === 'hens' && rankTransfers(s)) {
        const path = finishes[raw(placement(s))]
        if (path)
          improve(finish('winning', 'plan', {
            ...direct(match(moves, path[0])),
            outcome: 'HEN_WIN',
            upper: path[1],
            hits: 1,
            practical: method,
          }))
      }
    }
    const winner = await bounded(bound)
    if (winner) return winner
    if (!broken && support) {
      // In an arbitrary context, D's winner still has a non-loss strategy.
      // No claim about its original distance or decisive outcome survives.
      if (v === 'R' && !exact && base?.label === win(side) && base.dtm != null) {
        const i = children.findIndex((b) => {
          const value = table?.lookup(raw(placement(b)))
          return value?.label === base.label && value.dtm === base.dtm! - 1 && !inspect(b, r).result
        })
        if (i >= 0) return finish('safe', 'D', { ...direct(moves[i]), hits: 1, proof: rootProof })
      }
      if (
        top?.outcome === 'DRAW' &&
        (v !== 'R' ||
          (base?.label === 'FOX_WIN' && side === 'hens') ||
          (base?.label === 'HEN_WIN' && side === 'foxes'))
      )
        return practical(finish('safe', 'D', { ...direct(top.move), hits: 1, proof: childProof }))
    }
    if (j.engine === 'certified') {
      if (top?.outcome === 'DRAW') return finish('safe', 'rules', direct(top.move))
      return finish('unsupported', 'certified')
    }
    if (master && side === 'foxes' && (v === 'R' || v === 'D')) {
      const t = performance.now()
      const proof = foxWin(s, moves, Math.min(deadline, t + Math.min(65, ms * 0.08)))
      spent += performance.now() - t
      if (proof)
        return finish('winning', 'rules', {
          ...direct(proof.move), outcome: 'FOX_WIN', upper: proof.upper, proof: 'rules',
        })
    }
  }
  if (
    !playing && j.book &&
    assisted &&
    (v === 'D' || (v === 'R' && rankTransfers(s))) &&
    !limited &&
    !history.includes(root)
  )
    try {
      const entry = await optional(bookEntry(root))
      if (entry && !history.includes(entry[1]) && !s.visits?.[entry[1]]) {
        const m = match(moves, entry[0])
        if (positionKey(applyMove(s, m, r)) !== entry[1]) throw Error('Stale book')
        return finish('bookMove', 'book', { ...direct(m), proof: release.bookSource })
      }
    } catch {
      limited = true
    }
  if (accelerated !== null && !broken) {
    const kernel = await getKernel()
    if (kernel) {
      const complete = (iteration: PortableIteration) =>
        finish('estimate', plan.engine, {
          ...iteration, pv: [iteration.move], practical: method,
        })
      try {
        const z = kernel.search(s, moves, {
          mode: accelerated, multi: plan.multi,
          nodes: 50000000, depth: 48, until: deadline - (plan.multi ? 40 : 30),
          lookup: table ? byte : undefined,
          progress: partial ? (a) => partial(complete(a)) : undefined,
        })
        if (z) return plan.multi ? practical(complete(z), false) : complete(z)
      } catch {
        discard()
      }
    }
    limited = true
  }
  let engine = weak
    ? 'easy'
    : !playing && j.engine && j.engine !== 'auto'
      ? j.engine
      : !assisted && level === 'intermediate'
        ? 'fast'
        : v === 'R'
          ? playing && level === 'master' && side === 'hens'
            ? 'specialist'
            : 'h8'
          : 'classic'
  let evaluate: ReturnType<typeof h6>['leaf'] | undefined
  let recent = history
  try {
    if (engine === 'h8') {
      if (v !== 'R' || !assisted) throw Error('H8V requires assisted Standard R')
      value ??= compileValue(await optional(valueWeights(notice)))
      evaluate = memoValue(value)
    } else if (engine === 'neural' || engine === 'specialist') {
      if (v !== 'D' && v !== 'R') throw Error('Only D models')
      if (engine === 'neural') {
        net ??= h7(await optional(json('h7')))
        const q = net.policy(placement(s)),
          choice = q.actions[q.policy.indexOf(Math.max(...q.policy))]
        const hint = positionKey(children[moves.indexOf(match(moves, choice))])
        recent = [...history, ...children.map(positionKey).filter((x) => x !== hint)]
      } else {
        if (!specialist) {
          const [h6data, h5data] = await optional(Promise.all([json('h6'), json('h5')]))
          specialist = h6(h6data, h5data.model)
        }
        const leaf = specialist.leaf
        evaluate = (b, m) => leaf(placement(b), m)
      }
    }
  } catch {
    limited = true
    engine = 'classic'
  }
  const nodes = Math.max(0, Math.min(5000000, Math.floor(j.nodes ?? 5000000)))
  const full = (j.kind !== 'move' && j.kind !== 'control') || weak || playing
  const tag =
    engine === 'h8'
      ? 'H8V'
      : engine === 'neural'
        ? 'H7-v1/H4'
        : engine === 'specialist'
          ? 'H6-noValue'
          : engine === 'fast'
            ? 'B'
            : weak
              ? 'H1'
              : 'A'
  let visits = 0
  function report(a: Iteration) {
    const lines = full ? ranked(a, side) : [{ move: a.pv[0], pv: a.pv, score: a.score }]
    return finish('estimate', tag, {
      move: a.pv[0],
      lines,
      pv: a.pv,
      score: a.score,
      depth: a.depth,
      visits,
      hits: a.work.tableHits,
    })
  }
  const q = search(s, r, {
    nodes,
    timeMs: Math.max(
      1,
      Math.floor(Math.min(ms - spent, deadline - performance.now()) -
        (playing && !weak ? Math.min(0.15 * ms, 40) : 0)),
    ),
    depth,
    seed,
    leaf: weak ? 'H1' : 'H4',
    fullRoot: full,
    regional: broken || v === 'R' ? undefined : table?.probe,
    transfer: !broken && v === 'R' ? table?.probe : undefined,
    tuning:
      engine === 'classic' || weak
        ? undefined
        : {
            packed: true,
            staged: true,
            pvs: true,
            buckets: true,
            group: true,
            tableMaterialCeiling: 13,
            aspiration: 55,
            recent,
            evaluate,
          },
    progress:
      partial && !weak
        ? (a) => {
            visits += a.work.nodes
            partial(report(a))
          }
        : undefined,
  })
  const last = q.iterations.at(-1)
  if (!last) {
    // A very slow device may not finish even one iteration. Keep the
    // fallback label and never invent a score for an unsearched move.
    let move = q.move ?? moves[0]
    if (playing && side === 'hens' && v === 'R' && !broken &&
        (level === 'intermediate' || level === 'hard' || level === 'expert')) {
      const after = children[moves.findIndex((m) => code(m) === code(move))]
      const reply = inspect(after, r)
      if (!reply.result && reply.moves.some((m) => m.captures.length) &&
          !houseWin(s, [move], [after], performance.now() + 2)) {
        const quiet = children.findIndex((b) => {
          const a = inspect(b, r)
          return !a.result && !a.moves.some((m) => m.captures.length) &&
            table?.lookup(raw(placement(b)))?.label !== 'FOX_WIN'
        })
        if (quiet >= 0) move = moves[quiet]
      }
    }
    return finish('fallback', tag, { ...direct(move), visits: q.stats.nodes })
  }
  if (weak) {
    const list = ranked(last, side)
    const live = playing ? list.filter((x) => !inspect(applyMove(s, x.move, r), r).result) : list
    const options = live.length ? live : list
    const pick = options[Math.floor(rng() * Math.min(3, options.length))]
    return finish('simple', tag, {
      practical: playing ? method : undefined,
      ...direct(pick?.move ?? q.move!),
      visits: q.stats.nodes,
      depth: 1,
    })
  }
  return practical({ ...report(last), hits: q.stats.tableHits, visits: q.stats.nodes }, false)
}
