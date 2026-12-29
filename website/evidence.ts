import { frontierCache, FrontierUnavailable } from './frontierCache.ts'
import { flip, radix } from '../src/perf/moves.ts'
import type { Probe } from '../src/integration/evidence.ts'
import type { Outcome, Variant } from '../src/exact/schema.ts'
import type { Policy } from '../agent/policies.ts'
import { valueDigest } from './valueDigest.ts'
import { locked } from './locked.ts'
import { count, nodes, type GameState } from '../src/engine/index.ts'
import { release } from './release.ts'
import type { SourceState } from './protocol.ts'

type Notice = (s: SourceState) => void
type Asset = keyof typeof release.sha
type Pack = 9 | 10 | 11
const urls = {
  value: new URL('./assets/h8v.bin', import.meta.url),
  9: new URL('./assets/locked9.bin', import.meta.url),
  10: new URL('./assets/locked10.bin', import.meta.url),
  11: new URL('./assets/locked11.bin', import.meta.url),
  table: new URL('./assets/d.bin', import.meta.url),
  proof: new URL('./assets/sparse.json', import.meta.url),
  book: new URL('./assets/book.json', import.meta.url),
  h5: new URL('../agent/models/H5.json', import.meta.url),
  h6: new URL('../learning/models/noValue.json', import.meta.url),
  h7: new URL('../reinforcement/models/v1.json', import.meta.url),
}
export class LoadError extends Error {}
async function bytes(asset: Asset | Pack | 'value', notice: Notice) {
  notice('loading')
  let data: ArrayBuffer
  try {
    const response = await fetch(urls[asset], { signal: AbortSignal.timeout(7000) })
    if (!response.ok) throw Error()
    data = await response.arrayBuffer()
  } catch {
    throw new LoadError(String(asset))
  }
  notice('verifying')
  const sum = await crypto.subtle.digest('SHA-256', data)
  if (
    Array.from(new Uint8Array(sum), (v) => v.toString(16).padStart(2, '0')).join('') !==
    (typeof asset === 'number'
      ? locked.parts[asset].sha
      : asset === 'value'
        ? valueDigest
        : release.sha[asset])
  )
    throw Error('Release mismatch')
  return data
}
export const valueWeights = (notice: Notice) => bytes('value', notice)
export async function json(asset: Exclude<Asset, 'table'>, notice: Notice = () => {}) {
  return JSON.parse(new TextDecoder().decode(await bytes(asset, notice)))
}
const issued = new WeakSet<object>()
export function requireProbe(p: Probe, v: Variant, history = 'none') {
  if (!issued.has(p) || v !== 'D' || history !== 'none')
    throw Error('Incompatible browser evidence')
}
type Fact = { label: Outcome; dtm: number | null }
const unknown = Object.freeze({ label: 'UNKNOWN', dtm: null })
export async function loadTable(notice: Notice) {
  if (
    release.scope !== 'cross33-v1/v1/all/1/1/0/none' ||
    release.format !== 1 ||
    release.domains.length !== 10
  )
    throw Error('Scope mismatch')
  const buf = await bytes('table', notice)
  const data = await new Response(
    new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer()
  if (data.byteLength !== release.rows * 1064) throw Error('Invalid dimensions')
  const masks = new Map<number, Uint8Array>(),
    view = new DataView(data)
  for (let i = 0; i < data.byteLength; i += 1064)
    masks.set(view.getFloat64(i, true), new Uint8Array(data, i + 8, 1056))
  if (masks.size !== release.rows) throw Error('Duplicate masks')
  const extra = frontierCache(release.scope)
  const additions = new Map<number, string>()
  const pending = new Map<Pack, Promise<void>>()
  async function add(n: Pack, notice: Notice) {
    if (locked.scope !== release.scope || locked.format !== release.format)
      throw Error('Incompatible pack')
    const b = await bytes(n, notice)
    const raw = await new Response(
      new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer()
    const info = locked.parts[n]
    if (raw.byteLength !== info.rows * 1064 || raw.byteLength !== info.decoded)
      throw Error('Pack dimensions')
    const v = new DataView(raw),
      rows = new Map<number, Uint8Array>()
    for (let i = 0; i < raw.byteLength; i += 1064) {
      const h = v.getFloat64(i, true)
      if (
        !Number.isSafeInteger(h) ||
        h >= radix ||
        (h & 63) !== 63 ||
        count(BigInt(h)) !== n ||
        masks.has(h) ||
        rows.has(h)
      )
        throw Error('Pack key')
      rows.set(h, new Uint8Array(raw, i + 8, 1056))
    }
    for (const [h, row] of rows) {
      masks.set(h, row)
      additions.set(h, info.sha)
    }
  }
  async function ensure(states: GameState[], notice: Notice) {
    const jobs = new Set<Promise<void>>()
    for (const s of states) {
      if ((s.hens & 63n) !== 63n) continue
      const n = count(s.hens)
      if (n !== 9 && n !== 10 && n !== 11) continue
      if (n === 11 && nodes.reduce((p, x) => p + (x.bit & s.hens ? x.y : 0), 0) > 19) continue
      if (masks.has(Math.min(Number(s.hens), flip(Number(s.hens)) % radix))) continue
      if (!pending.has(n))
        pending.set(
          n,
          add(n, notice).catch((e) => {
            pending.delete(n)
            throw e
          }),
        )
      jobs.add(pending.get(n)!)
    }
    await Promise.all(jobs)
    await extra.ensure(states, notice)
  }
  function proof(k: number) {
    return (
      extra.proof(k) ?? additions.get(Math.min(k % radix, flip(k) % radix)) ?? release.sha.table
    )
  }
  function lookup(k: number): Fact | undefined {
    const other = flip(k),
      id = k % radix <= other % radix ? k : other
    const v = masks.get(id % radix)?.[Math.floor(id / radix)] || extra.lookup(id)
    if (!v) return
    return v === 1
      ? { label: 'DRAW', dtm: null }
      : v >= 128
        ? { label: 'FOX_WIN', dtm: v - 128 }
        : { label: 'HEN_WIN', dtm: v - 2 }
  }
  // Restricted to internal leaf probes. The adapter handles root policies before entering search.
  const probe = Object.freeze({
    variant: 'D',
    ids: Object.freeze([...release.domains]),
    foldable: true,
    fact: (k: number) => lookup(k) ?? unknown,
    explain: () => undefined,
    policy: () => {
      throw Error('Root policy must be checked before search')
    },
  }) as unknown as Probe
  issued.add(probe)
  return Object.freeze({ lookup, probe, ensure, proof, usage: extra.usage })
}
let table: Awaited<ReturnType<typeof loadTable>> | undefined
let loading: ReturnType<typeof loadTable> | undefined
let sparse: Record<string, Policy> | undefined,
  book: Record<string, [string, string, number]> | undefined
export async function bookEntry(root: string) {
  book ??= await json('book')
  return book![root]
}
// A timed-out request may still have installed a verified root or local proof.
// Only publish chunks after validation. Pending or failed bytes are unavailable.
export function resident(material: boolean, failed?: SourceState) {
  return { failed, table: material ? table : undefined, local: (s: string) => sparse?.[s] }
}
export async function evidence(material: boolean, notice: Notice, states: GameState[] = []) {
  let failed: SourceState | undefined
  const fail = (e: unknown) => {
    failed =
      e instanceof LoadError || e instanceof FrontierUnavailable
        ? 'networkFailed'
        : 'verificationFailed'
  }
  if (material)
    try {
      table ??= await (loading ??= loadTable(notice).finally(() => {
        loading = undefined
      }))
      await table.ensure(states, notice)
    } catch (e) {
      fail(e)
    }
  try {
    sparse ??= await json('proof', notice)
  } catch (e) {
    fail(e)
  }
  notice(failed ?? 'ready')
  return resident(material, failed)
}
