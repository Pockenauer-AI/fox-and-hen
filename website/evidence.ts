import { flip, radix } from '../src/perf/moves.ts'
import type { Probe } from '../src/integration/evidence.ts'
import type { Outcome, Variant } from '../src/exact/schema.ts'
import type { Policy } from '../agent/policies.ts'
import { release } from './release.ts'
import type { SourceState } from './protocol.ts'

type Notice = (s: SourceState) => void
type Asset = keyof typeof release.sha
const urls = {
  table: new URL('./assets/d.bin', import.meta.url),
  proof: new URL('./assets/sparse.json', import.meta.url),
  book: new URL('./assets/book.json', import.meta.url),
  h5: new URL('../agent/models/H5.json', import.meta.url),
  h6: new URL('../learning/models/noValue.json', import.meta.url),
  h7: new URL('../reinforcement/models/v1.json', import.meta.url),
}
export class LoadError extends Error {}
async function bytes(asset: Asset, notice: Notice) {
  notice('loading')
  let data: ArrayBuffer
  try {
    const response = await fetch(urls[asset], { signal: AbortSignal.timeout(7000) })
    if (!response.ok) throw Error()
    data = await response.arrayBuffer()
  } catch {
    throw new LoadError(asset)
  }
  notice('verifying')
  const sum = await crypto.subtle.digest('SHA-256', data)
  if (
    Array.from(new Uint8Array(sum), (v) => v.toString(16).padStart(2, '0')).join('') !==
    release.sha[asset]
  )
    throw Error('Release mismatch')
  return data
}
export async function json(asset: Exclude<Asset, 'table'>, notice: Notice = () => {}) {
  return JSON.parse(new TextDecoder().decode(await bytes(asset, notice)))
}
const issued = new WeakSet<object>()
export function requireProbe(p: Probe, v: Variant, history = 'none') {
  if (!issued.has(p) || v !== 'D' || history !== 'none') throw Error('Incompatible browser evidence')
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
  function lookup(k: number): Fact | undefined {
    const other = flip(k),
      id = k % radix <= other % radix ? k : other
    const v = masks.get(id % radix)?.[Math.floor(id / radix)]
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
  return Object.freeze({ lookup, probe })
}
let table: Awaited<ReturnType<typeof loadTable>> | undefined
let sparse: Record<string, Policy> | undefined,
  book: Record<string, [string, string, number]> | undefined
export async function bookEntry(root: string) {
  book ??= await json('book')
  return book![root]
}
export async function evidence(material: boolean, notice: Notice) {
  let failed: SourceState | undefined
  const fail = (e: unknown) => {
    failed = e instanceof LoadError ? 'networkFailed' : 'verificationFailed'
  }
  if (material)
    try {
      table ??= await loadTable(notice)
    } catch (e) {
      fail(e)
    }
  try {
    sparse ??= await json('proof', notice)
  } catch (e) {
    fail(e)
  }
  notice(failed ?? 'ready')
  return { failed, table: material ? table : undefined, local: (s: string) => sparse?.[s] }
}
