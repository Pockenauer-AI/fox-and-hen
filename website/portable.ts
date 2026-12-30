import {
  deserializeState, positionKey, type GameState, type Move,
} from '../src/engine/index.ts'
import { placement } from '../src/engine/repetition.ts'
import { code } from '../src/exact/schema.ts'
import { raw, generate } from '../src/perf/moves.ts'
import { kernelPin } from './kernelPin.ts'
import { certify, continuations, type Lookup } from './certificate.ts'
import type { Line } from './protocol.ts'

type Interface = {
  memory: WebAssembly.Memory
  slot(): number
  outcome(): number
  decide(k: number, n: number, mode: number, flags: number, limit: number, depth: number, until: number, order: number): number
  prove(k: number, n: number, flags: number, limit: number, depth: number, until: number): number
}
export type Iteration = {
  move: Move
  lines: Line[]
  depth: number
  score: number
  visits: number
  hits: number
}
type Limits = { until: number; nodes: number; depth: number; lookup?: Lookup }
const maxActions = 2048
const maxPrior = 512
const key = (s: GameState) => raw(placement(s))
const fail = (): never => { throw Error('Unsupported search packet') }

export function prior(s: GameState) {
  const values: number[] = []
  if (s.visits) {
    const root = positionKey(s)
    if (!s.visits[root]) fail()
    for (const [k, n] of Object.entries(s.visits)) {
      if (!Number.isInteger(n) || n < 1 || n > 2) fail()
      for (let i = Number(k === root); i < n; i++) {
        if (values.length >= maxPrior) fail()
        values.push(key(deserializeState(k)))
      }
    }
  }
  return values
}

// The activity and the lookup are scoped to one synchronous decision.
// Search results never cross a rule, history, model or objective boundary.
export async function instantiate(bytes: ArrayBuffer) {
  if (bytes.byteLength !== kernelPin.bytes) fail()
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  if (Array.from(digest, x => x.toString(16).padStart(2, '0')).join('') !== kernelPin.sha) fail()
  let busy = false
  let read: Lookup | undefined
  let onProgress: ((offset: number) => void) | undefined
  const module = await WebAssembly.compile(bytes)
  const core = new WebAssembly.Instance(module, {env: {
    overdue: (t: number) => Number(performance.now() >= t),
    probe: (k: number) => read?.(k) ?? 0,
    notify: (offset: number) => onProgress?.(offset),
  }}).exports as unknown as Interface
  const slot = core.slot()
  const plans = continuations()
  function prepare(s: GameState, moves: readonly Move[]) {
    if (busy || !moves.length || moves.length > maxActions) fail()
    const past = prior(s)
    const k = key(s)
    const ordered: Move[] = []
    if (generate(k, 'D', ordered) || ordered.length !== moves.length) fail()
    const ids = new Map(moves.map(m => [code(m), m]))
    if (moves.length !== ids.size) fail()
    const legal = ordered.map(m => {
      const id = code(m)
      const action = ids.get(id) ?? fail()
      ids.delete(id)
      return action
    })
    new Float64Array(core.memory.buffer, slot, maxPrior).set(past)
    return {k, n: past.length, legal}
  }
  function search(s: GameState, moves: readonly Move[], options: Limits & {
    mode?: number
    multi?: boolean
    progress?: (v: Iteration) => void
  }) {
    const {until, nodes, depth, lookup, mode = 1, multi = true, progress} = options
    if (!Number.isFinite(until) || performance.now() >= until || nodes < 1) return
    const {k, n, legal} = prepare(s, moves)
    const flags = 1479 | (s.visits ? 0 : 16) | (multi ? 32 : 0) | (lookup ? 8 : 0)
    function result(offset: number): Iteration | undefined {
      const buffer = core.memory.buffer
      const head = new Int32Array(buffer, offset, 12)
      const ply = head[1], visits = head[2], hits = head[3], size = head[10]
      if (head[11] !== legal.length || visits < 0 || visits > nodes || ply < 0 || ply > depth) fail()
      if (!ply && !size) return
      if (!ply || size !== legal.length) fail()
      const cells = new Int32Array(buffer, offset + 48, size * 4)
      if (cells[2] !== 0 || head[0] !== cells[1]) fail()
      const seen = new Set<number>()
      const lines: Line[] = []
      for (let i = 0; i < cells.length; i += 4) {
        const index = cells[i]
        if (seen.has(index) || !legal[index] || Math.abs(cells[i+2]) > 1) fail()
        seen.add(index)
        if (cells[i+2]) {
          if (multi) fail()
          continue
        }
        const move = legal[index]
        const v = cells[i+1] / 1000
        // Every numeric score here is an estimate, including mate scores.
        const score = Math.abs(v) > 90000 ? Math.sign(v) * 900000 : v
        lines.push({move, pv:[move], score})
      }
      return {move:lines[0].move, score:lines[0].score!, depth:ply, visits, hits, lines}
    }
    try {
      busy = true
      read = lookup
      onProgress = progress ? (offset) => {
        const v = result(offset)
        if (v) progress(v)
      } : undefined
      if (core.decide(k, n, mode, flags, nodes, depth, until, 0) !== 0) fail()
      return result(core.outcome())
    } finally {
      busy = false
      read = undefined
      onProgress = undefined
    }
  }
  function prove(s: GameState, moves: readonly Move[], options: Limits & { verifyUntil: number }) {
    const {until, nodes, depth, lookup, verifyUntil} = options
    if (!Number.isFinite(until) || performance.now() >= until || nodes < 1) return
    const {k, n, legal} = prepare(s, moves)
    try {
      busy = true
      read = lookup
      const ptr = core.prove(k, n, (s.visits ? 0 : 16) | (lookup ? 8 : 0), nodes, depth, until)
      if (!ptr) fail()
      const mem = core.memory.buffer
      const [upper, completed, work, , , , count] = new Uint32Array(mem, ptr, 8)
      if (upper > completed || completed > depth || count > 65528 || work > nodes || !!upper !== !!count) fail()
      if (!upper || performance.now() >= verifyUntil) return
      const proof = Uint32Array.from(new Uint32Array(mem, ptr+32, count))
      const move = legal[proof[0]] ?? fail()
      const v = certify(s, {move, upper, proof}, verifyUntil, lookup)
      plans.insert(v.path)
      return { move, upper: v.upper, visits: work, hits: v.ranked }
    } finally {
      busy = false
      read = undefined
    }
  }
  return {
    search, prove, recall: plans.find,
    bytes: () => core.memory.buffer.byteLength,
    certificateBytes: plans.bytes,
  }
}

export type Kernel = Awaited<ReturnType<typeof instantiate>>
let ready: Kernel | undefined
let pending: Promise<Kernel> | undefined
export function cached() { return ready }
export function discard() { ready = undefined }
export function portable() {
  if (ready) return Promise.resolve(ready)
  if (pending) return pending
  pending = (async () => {
    const reply = await fetch(new URL('./assets/cross33.wasm', import.meta.url), {
      signal: AbortSignal.timeout(1050), credentials:'omit', redirect:'error',
    })
    if (!reply.ok) throw Error('Optional kernel unavailable')
    const bytes = await reply.arrayBuffer()
    ready = await instantiate(bytes)
    return ready
  })().finally(() => { pending = undefined })
  return pending
}
