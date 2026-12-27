import { at, count, full, mask, mirrorId, nodes } from './board.ts'
import { checkRules, defaultRules, type GameState, type Position, type Rules } from './types.ts'

export function positionKey(p: Position) {
  return [p.hens.toString(16), p.foxes.toString(16), p.turn].join('.')
}

function parsePosition(key: string): Position {
  if (typeof key !== 'string' || !/^[0-9a-f]{1,9}\.[0-9a-f]{1,9}\.(hens|foxes)$/.test(key))
    throw new Error('Invalid position format')
  const [h, f, side] = key.split('.')
  const p: Position = {
    hens: BigInt('0x' + h),
    foxes: BigInt('0x' + f),
    turn: side === 'hens' ? 'hens' : 'foxes',
  }
  if (
    positionKey(p) !== key ||
    (p.hens | p.foxes) & ~full ||
    p.hens & p.foxes ||
    count(p.foxes) !== 2 ||
    count(p.hens) > 20
  )
    throw new Error('Use two foxes and up to 20 hens on distinct board nodes')
  return p
}

export function startPosition(input: Position, rules = defaultRules): GameState {
  checkRules(rules)
  const key = positionKey(input)
  const p = parsePosition(key)
  return rules.threefold ? { ...p, visits: { [key]: 1 } } : p
}

export function createInitialState(rules = defaultRules) {
  return startPosition(
    {
      hens: mask(nodes.filter((n) => n.y >= 3).map((n) => n.id)),
      foxes: mask([at(2, 2), at(4, 2)]),
      turn: 'hens',
    },
    rules,
  )
}

export function serializeState(p: GameState) {
  const key = positionKey(p)
  if (!p.visits) return key
  return [
    key,
    ...Object.keys(p.visits)
      .sort()
      .map((k) => k + ':' + p.visits![k]),
  ].join('|')
}

export function deserializeState(serialized: string): GameState {
  const [key, ...history] = serialized.trim().split('|')
  const p = parsePosition(key)
  if (!history.length) return p
  const visits: Record<string, number> = {}
  for (const entry of history) {
    const [k, n, ...rest] = entry.split(':')
    parsePosition(k)
    if (rest.length || !['1', '2', '3'].includes(n) || visits[k] || (n === '3' && k !== key))
      throw new Error('Invalid repetition counts')
    visits[k] = Number(n)
  }
  if (!visits[key]) throw new Error('Missing current occurrence')
  return { ...p, visits }
}

export function hashState(state: GameState, rules: Rules = defaultRules) {
  checkRules(rules)
  const { sideways, mandatoryCapture, mandatoryContinuation, threefold } = rules
  return [
    'v1',
    sideways,
    +mandatoryCapture,
    +mandatoryContinuation,
    +threefold,
    serializeState(state),
  ].join('/')
}

export function mirrorBits(bits: bigint) {
  let result = 0n
  for (const n of nodes) if (bits & n.bit) result |= nodes[mirrorId[n.id]].bit
  return result
}
function reflect(p: Position): Position {
  return { hens: mirrorBits(p.hens), foxes: mirrorBits(p.foxes), turn: p.turn }
}
export function mirrorState(p: GameState): GameState {
  if (!p.visits) return reflect(p)
  const visits: Record<string, number> = {}
  for (const [k, v] of Object.entries(p.visits)) visits[positionKey(reflect(parsePosition(k)))] = v
  return { ...reflect(p), visits }
}
export function canonicalizeState(p: GameState) {
  const mirrored = mirrorState(p)
  return serializeState(p) <= serializeState(mirrored) ? p : mirrored
}
