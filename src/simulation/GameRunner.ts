import { type Agent, seededRandom } from '../agents/Agent.ts'
import {
  applyMove,
  count,
  createInitialState,
  deserializeState,
  serializeState,
  inspect,
  type GameState,
  type Rules,
  type Side,
} from '../engine/index.ts'

export interface GameOptions extends Record<Side, Agent> {
  rules: Rules
  seed: number
  maxPlies: number
  initial?: GameState
  signal?: AbortSignal
}

export function validateOptions({ seed, maxPlies }: GameOptions) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw RangeError('Expected an unsigned 32-bit seed')
  if (!Number.isSafeInteger(maxPlies) || maxPlies < 0) throw RangeError('Invalid ply limit')
}
export async function runGame(options: GameOptions) {
  validateOptions(options)
  const { seed, maxPlies, signal } = options
  const rules = Object.freeze({ ...options.rules })
  const random = seededRandom(seed)
  let state = options.initial
    ? deserializeState(serializeState(options.initial))
    : createInitialState(rules)
  const startingHens = count(state.hens)
  const recent: string[] = []
  for (let plies = 0; ; plies++) {
    signal?.throwIfAborted()
    const { moves, result } = inspect(state, rules)
    if (result || plies >= maxPlies)
      return {
        seed,
        plies,
        captured: startingHens - count(state.hens),
        winner: result?.winner ?? 'truncated',
        reason: result?.reason ?? 'limit',
        state,
      } as const
    if (state.visits) Object.freeze(state.visits)
    recent.push(serializeState(state))
    if (recent.length > 16) recent.shift()
    const move = await options[state.turn].selectMove(Object.freeze(state), moves, {
      rules,
      random,
      signal,
      recent: recent.slice(),
    })
    signal?.throwIfAborted()
    state = applyMove(state, move, rules)
  }
}
