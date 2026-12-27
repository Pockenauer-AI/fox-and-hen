import { A, N, features, moveFeatures, normalized } from './encoding.ts'
import { type GameState, type Move, inspect } from '../src/engine/index.ts'
import { D, code } from './io.ts'
import { clamp, potential } from './reward.ts'
export const version = 'H7-D-1'
export type Model = {
  version: string
  name: string
  parent: string | null
  width: number
  roles: boolean
  shape: boolean
  inputs: string
  weights: number[]
}
export const size = (d: number, roles: boolean) => (N + 1) * d + (5 + A * (roles ? 2 : 1)) * (d + 1)
export function compile(m: Model) {
  const d = m.width,
    w = Float32Array.from(m.weights),
    h = new Float64Array(d),
    base = d * (N + 1)
  if (
    m.version !== version ||
    ![16, 32, 64].includes(d) ||
    typeof m.roles !== 'boolean' ||
    typeof m.shape !== 'boolean' ||
    w.length !== size(d, m.roles) ||
    !w.every(Number.isFinite)
  )
    throw Error('Incompatible H7 export')
  function state(x: number[]) {
    if (x.length !== N || !x.every(Number.isFinite)) throw Error('bad input')
    let i = 0
    for (let j = 0; j < d; j++) {
      let a = w[i++]
      for (let l = 0; l < N; l++) a += x[l] * w[i++]
      h[j] = Math.tanh(a)
    }
  }
  function head(i: number) {
    let k = base + i * (d + 1),
      z = w[k++]
    for (let j = 0; j < d; j++) z += w[k++] * h[j]
    return z
  }
  function run(x: number[], actions?: Float32Array[]) {
    state(x)
    const wdl = normalized([head(0), head(1), head(2)]),
      distance = 1 / (1 + Math.exp(-head(3)))
    const scalar = clamp(1.25 * Math.tanh(head(4)) + (m.shape ? potential(x) : 0))
    const value = 0.55 * (wdl[2] - wdl[0]) + 0.45 * scalar
    if (!Number.isFinite(value + distance)) throw Error('invalid value')
    if (!actions) return { value, wdl, scalar, distance, logits: [], policy: [] }
    const start = 5 + (m.roles && x[24] < 0 ? A : 0)
    const f = new Float64Array(A)
    for (let i = 0; i < A; i++) f[i] = head(start + i)
    const logits = actions.map((a) => {
      let z = 0
      for (let j = 0; j < a.length; j += 2) z += f[a[j]] * a[j + 1]
      return z
    })
    return { value, wdl, scalar, distance, logits, policy: normalized(logits) }
  }
  const evaluate = (s: GameState, v: readonly Move[]) => run(features(s, v))
  const leaf = (s: GameState, v: readonly Move[]) => {
    const y = evaluate(s, v)
    return Math.round(1000 * 660 * y.value * (1 - 0.2 * y.distance)) / 1000
  }
  const policy = (s: GameState) => {
    const a = inspect(s, D)
    if (a.result || s.visits) throw Error('policy requires live D')
    const result = run(features(s, a.moves), moveFeatures(s, a.moves))
    return { ...result, actions: a.moves.map((x) => code(x)) }
  }
  return { evaluate, leaf, policy, run }
}
export type Net = ReturnType<typeof compile>
