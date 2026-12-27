export type Side = 'hens' | 'foxes'
export interface Rules {
  readonly sideways: 'all' | 'none' | 'entrance'
  readonly mandatoryCapture: boolean
  readonly mandatoryContinuation: boolean
  readonly threefold: boolean
}
export const defaultRules: Rules = Object.freeze({
  sideways: 'all',
  mandatoryCapture: true,
  mandatoryContinuation: true,
  threefold: false,
})

export function checkRules(r: Rules) {
  if (
    (r.sideways !== 'all' && r.sideways !== 'entrance' && r.sideways !== 'none') ||
    typeof r.mandatoryCapture !== 'boolean' ||
    typeof r.mandatoryContinuation !== 'boolean' ||
    typeof r.threefold !== 'boolean'
  )
    throw new TypeError('Invalid rules')
}

export interface Position {
  readonly hens: bigint
  readonly foxes: bigint
  readonly turn: Side
}
export interface GameState extends Position {
  // Includes current occurrence. Absent for the infinite-play convention.
  readonly visits?: Readonly<Record<string, number>>
}
export interface Move {
  readonly from: number
  readonly path: readonly number[]
  readonly captures: readonly number[]
}
export type GameResult =
  | { winner: 'hens'; reason: 'henhouse' | 'foxes-blocked' }
  | { winner: 'foxes'; reason: 'too-few-hens' | 'hens-blocked' }
  | { winner: 'draw'; reason: 'threefold' }
  | null
