import { inputs, version, strategicNames, encoding } from './features.ts'
import { score, type Model as H5 } from '../agent/h5.ts'
import type { GameState, Move } from '../src/engine/index.ts'
export type Model = {
  format: typeof version
  kind: string
  base: 'H5' | 'direct'
  spatial: boolean
  width: number
  mean: number[]
  scale: number[]
  weights: number[]
  h5: string
  training: string
}
export const size = (n: number, width: number) =>
  width ? (n + 1) * width + (width + 1) * 4 : (n + 1) * 4
export const gate = (x: number) => 0.32 + 0.52 * Math.max(0, Math.min(1, (11 * x - 1) / 5))
export function validate(m: Model) {
  const n = m.spatial ? encoding.length : strategicNames.length
  if (
    m.format !== version ||
    typeof m.spatial !== 'boolean' ||
    (m.base !== 'direct' && m.base !== 'H5') ||
    !Number.isInteger(m.width) ||
    m.width < 0 ||
    m.width > 128 ||
    m.mean.length !== n ||
    m.scale.length !== n ||
    m.weights.length !== size(n, m.width) ||
    !m.mean.every(Number.isFinite) ||
    !m.scale.every((x) => Number.isFinite(x) && x > 0) ||
    !m.weights.every(Number.isFinite)
  )
    throw Error('Incompatible model')
}
export function normalize(x: number[], m: Model) {
  for (let i = 0; i < m.mean.length; i++)
    x[i] = Math.max(-5, Math.min(5, (x[i] - m.mean[i]) * m.scale[i]))
  return x
}
export function combine(m: Model, z: number, base: number, phase: number) {
  const value = m.base === 'direct' ? z * 400 : base + gate(phase) * 400 * z
  if (!Number.isFinite(value)) throw Error('Invalid H6 output')
  return Math.round(1000 * Math.max(-8900, Math.min(8900, value))) / 1000
}
export function compile(m: Model, h: H5) {
  validate(m)
  const w = Float32Array.from(m.weights),
    d = m.width,
    n = m.mean.length,
    hidden = new Float64Array(d)
  if (!w.every(Number.isFinite)) throw Error('Float32 overflow')
  function predict(x: number[], output = 0) {
    if (x.length < n || output < 0 || output > 3) throw Error('Invalid features')
    let k = 0
    for (let j = 0; j < d; j++) {
      let a = w[k++]
      for (let i = 0; i < n; i++) a += x[i] * w[k++]
      hidden[j] = a > 0 ? a : a * 0.1
    }
    const source = d ? hidden : x
    k += output * ((d || n) + 1)
    let z = w[k++]
    for (let j = 0; j < (d || n); j++) z += w[k++] * source[j]
    if (!Number.isFinite(z)) throw Error('Nonfinite head')
    return z
  }
  function run(x: number[]) {
    const phase = x[1],
      base = m.base === 'H5' ? score(x, h) : 0
    return combine(m, predict(normalize(x, m)), base, phase)
  }
  const leaf = (s: GameState, v: readonly Move[]) => run(inputs(s, v, m.spatial))
  return { leaf, run, predict }
}
