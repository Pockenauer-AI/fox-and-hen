import { flip, radix } from '../src/perf/moves.ts'
import type { GameState } from '../src/engine/index.ts'
import type { SourceState } from './protocol.ts'
import { frontier, urls } from './tinyFrontier.ts'

type Notice = (state: SourceState) => void
const pop = new Uint8Array(128)
for (let i = 1; i < 128; i++) pop[i] = pop[i >> 1] + (i & 1)
export function formation(h: number) {
  const count = pop[h & 7]
  if (count < 2) return ''
  return (
    String(count) +
    pop[(h >>> 3) & 7] +
    pop[(h >>> 6) & 127] +
    pop[(h >>> 13) & 127] +
    pop[(h >>> 20) & 127] +
    pop[(h >>> 27) & 7] +
    pop[Math.floor(h / 1073741824)]
  )
}
function occupied(x: number) {
  x >>>= 0
  x -= (x >>> 1) & 0x55555555
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333)
  return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x1010101) >>> 24
}
const pairs = Array.from({ length: 528 }, (_, i) => {
  const b = Math.floor((1 + Math.sqrt(1 + 8 * i)) / 2),
    a = i - (b * (b - 1)) / 2
  return { a, b, left: 2 ** a - 1, right: 2 ** b - 1 }
})
export function slot(h: number, i: number) {
  const { a, b, left, right } = pairs[i >>> 1],
    x = a - occupied(h & left),
    y = b - occupied(h & right)
  return y * (y - 1) + 2 * x + (i & 1)
}
export const frontierLimit = 32 * 1024 * 1024
export class FrontierUnavailable extends Error {}
type Part = { data: Uint8Array; rows: Map<number, number>; wide: Map<number, number>; size: number }
async function bounded(body: ReadableStream<Uint8Array> | null, n: number) {
  if (!body) throw Error('Missing stream')
  const reader = body.getReader(),
    out = new Uint8Array(n)
  let pos = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      out.set(value, pos)
      pos += value.length
    }
    if (pos !== n) throw Error('Truncated pack')
    return out
  } finally {
    await reader.cancel()
  }
}
export function frontierCache(scope: string) {
  const groups = new Map<string, number>(),
    cache = new Map<number, Part>(),
    active = new Map<number, number>()
  const meta = frontier.packs
  let total = 0,
    peak = 0,
    evicted = 0,
    loading = Promise.resolve()
  if (frontier.scope !== scope || frontier.format !== 2 || urls.length !== meta.length)
    throw Error('Wrong table scope')
  for (const [i, t] of meta.entries())
    for (const id of t.groups) {
      if (groups.has(id)) throw Error('Ambiguous formation')
      groups.set(id, i)
    }
  function lookup(id: number) {
    const h = id % radix,
      i = active.get(h)
    if (i === undefined) return
    const p = cache.get(i)!,
      r = p.rows.get(h)!,
      z = slot(h, Math.floor(id / radix))
    return p.data[r * (p.size + 8) + 8 + z] || p.wide.get(r * p.size + z)
  }
  function proof(k: number) {
    const i = active.get(Math.min(k % radix, flip(k) % radix))
    return i === undefined ? undefined : meta[i].sha
  }
  async function load(i: number, notice: Notice, signal: AbortSignal) {
    const t = meta[i],
      size = (33 - t.n) * (32 - t.n)
    if (
      t.decoded !== (8 + size) * t.rows + 6 * t.extras ||
      t.decoded > 4350000 ||
      t.bytes > 4000000
    )
      throw Error('Dimensions')
    notice('loading')
    let compressed
    try {
      const r = await fetch(urls[i], { signal })
      if (!r.ok) throw Error()
      compressed = await bounded(r.body, t.bytes)
    } catch {
      throw new FrontierUnavailable()
    }
    notice('verifying')
    const sha = await crypto.subtle.digest('SHA-256', compressed)
    if (Array.from(new Uint8Array(sha), (x) => x.toString(16).padStart(2, '0')).join('') !== t.sha)
      throw Error('Release mismatch')
    const data = await bounded(
      new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip')),
      t.decoded,
    )
    const rows = new Map<number, number>(),
      wide = new Map<number, number>(),
      v = new DataView(data.buffer)
    for (let j = 0; j < t.rows; j++) {
      const h = v.getFloat64(j * (size + 8), true)
      if (
        !Number.isSafeInteger(h) ||
        h < 7 ||
        h >= radix ||
        groups.get(formation(h)) !== i ||
        h > flip(h) % radix ||
        rows.has(h) ||
        active.has(h)
      )
        throw Error('Bad mask')
      rows.set(h, j)
    }
    for (let j = (size + 8) * t.rows; j < t.decoded; j += 6) {
      const index = v.getUint32(j, true),
        d = v.getUint16(j + 4, true)
      if (wide.has(index) || index >= t.rows * size || d < 128) throw Error('Bad distance')
      wide.set(index, 128 + d)
    }
    if (signal.aborted) throw new FrontierUnavailable()
    for (const h of rows.keys()) active.set(h, i)
    cache.set(i, { data, rows, wide, size })
    total += t.decoded
    peak = Math.max(peak, total)
  }
  async function request(states: GameState[], notice: Notice) {
    const wanted = new Set<number>()
    for (const s of states) {
      const i = groups.get(formation(Number(s.hens)))
      if (i !== undefined) wanted.add(i)
    }
    if (!wanted.size) return
    const signal = AbortSignal.timeout(3500)
    let reserved = 0
    for (const i of wanted) {
      const bytes = meta[i].decoded
      if (bytes + reserved > frontierLimit) throw new FrontierUnavailable()
      reserved += bytes
      if (cache.has(i)) {
        const p = cache.get(i)!
        cache.delete(i)
        cache.set(i, p)
        continue
      }
      while (total + bytes > frontierLimit) {
        const victim = Array.from(cache.keys()).find((id) => !wanted.has(id))
        if (victim === undefined) throw new FrontierUnavailable()
        for (const h of cache.get(victim)!.rows.keys()) active.delete(h)
        total -= meta[victim].decoded
        cache.delete(victim)
        evicted++
      }
      await load(i, notice, signal)
    }
  }
  function ensure(states: GameState[], notice: Notice) {
    const next = loading.then(() => request(states, notice))
    loading = next.catch(() => {})
    return next
  }
  return { lookup, proof, ensure, usage: () => ({ total, peak, evicted, cached: cache.size }) }
}
