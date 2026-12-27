import { limits, measures, type Controls, type Failure } from './schema.ts'
export class Rejection extends Error {
  readonly status: Failure
  constructor(status: Failure, message: string) {
    super(message)
    this.status = status
  }
}
export function need(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new Rejection('INVALID', msg)
}
export function supported(ok: unknown, msg: string) {
  if (!ok) throw new Rejection('UNSUPPORTED', msg)
}
export function within(ok: unknown, msg: string) {
  if (!ok) throw new Rejection('RESOURCE_LIMIT', msg)
}
export function natural(n: unknown, max = Number.MAX_SAFE_INTEGER): asserts n is number {
  need(typeof n === 'number' && Number.isSafeInteger(n) && n >= 0, 'Expected a nonnegative safe integer')
  within(n <= max, 'Integer budget exceeded')
}
export function fields(x: unknown, list: string[]) {
  need(
    x !== null &&
      typeof x === 'object' &&
      !Array.isArray(x) &&
      Object.keys(x).length === list.length &&
      list.every((k) => Object.hasOwn(x, k)),
    'Missing or unexpected member',
  )
}
export function budget(o: Controls) {
  const start = performance.now(),
    stats = measures(),
    cap = { ...limits, ...o.limits }
  function sample() {
    stats.ms = performance.now() - start
    if (typeof process !== 'undefined' && process.resourceUsage)
      stats.peakKiB = Math.max(stats.peakKiB, process.resourceUsage().maxRSS)
    return stats
  }
  function poll() {
    if (o.signal?.aborted) throw new Rejection('INTERRUPTED', 'Cancelled')
    sample()
    within(stats.ms <= cap.ms, 'Time budget exceeded')
    within(stats.peakKiB / 1024 <= cap.rssMiB, 'Process RSS budget exceeded')
  }
  function prepare() {
    for (const [k, n] of Object.entries(cap)) {
      need(Object.hasOwn(limits, k), 'Unknown limit')
      natural(n)
    }
    poll()
  }
  return { cap, stats, poll, sample, prepare }
}
export type Budget = ReturnType<typeof budget>
// Only compact JSON with canonical tokens, optionally followed by one line ending.
// Round-trip equality rejects duplicate properties, lossy numeric conversions and alternate spellings.
export function parse(text: string, b: Budget): unknown {
  const start = performance.now()
  need(typeof text === 'string', 'Expected serialized proof')
  within(text.length <= b.cap.bytes, 'Byte limit')
  b.stats.bytes = new TextEncoder().encode(text).length
  within(b.stats.bytes <= b.cap.bytes, 'Byte limit')
  let depth = 0,
    quoted = false,
    escaped = false,
    containers = 0,
    separators = 0
  const cap = (n: number) => Math.min(text.length, n)
  const structures = 16 + 3 * cap(b.cap.dependencies) + 2 * cap(b.cap.nodes) + cap(b.cap.edges)
  const commas =
    32 + 6 * cap(b.cap.dependencies) + 3 * cap(b.cap.nodes) + 2 * cap(b.cap.edges) + cap(b.cap.witness)
  for (let i = 0; i < text.length; i++) {
    if (!(i % 65536)) b.poll()
    const c = text[i]
    if (escaped) {
      escaped = false
      continue
    }
    if (quoted && c === '\\') {
      escaped = true
      continue
    }
    if (c === '"') {
      quoted = !quoted
      continue
    }
    if (quoted) continue
    if (c === ',') within(++separators <= commas, 'JSON element budget')
    if (c === '[' || c === '{') {
      within(++depth <= Math.min(64, b.cap.nesting), 'Nesting limit')
      within(++containers <= structures, 'Container budget')
    } else if (c === ']' || c === '}') depth--
  }
  const value: unknown = JSON.parse(text)
  need(JSON.stringify(value) === text.replace(/\r?\n$/, ''), 'Noncanonical or duplicate JSON members')
  b.stats.parseMs = performance.now() - start
  b.poll()
  return value
}
