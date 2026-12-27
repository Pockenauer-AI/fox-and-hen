import type { GameState, Move, Rules } from '../engine/index.ts'

export interface AgentContext {
  readonly rules: Rules
  readonly random: () => number
  readonly timeBudgetMs?: number
  readonly signal?: AbortSignal
  readonly recent?: readonly string[]
}
export interface Agent {
  readonly name: string
  selectMove(
    state: Readonly<GameState>,
    moves: readonly Move[],
    context: AgentContext,
  ): Promise<Move> | Move
}

// Mulberry32, with an explicit 32-bit state for reproducible streams.
export function seededRandom(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let x = Math.imul(s ^ (s >>> 15), 1 | s)
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

export class RandomAgent implements Agent {
  readonly name = 'random'
  selectMove(_state: GameState, moves: readonly Move[], context: AgentContext) {
    context.signal?.throwIfAborted()
    if (!moves.length) throw new Error('No moves available')
    // Equal-width buckets on the 32-bit grid. Discard the incomplete final bucket.
    const range = 2 ** 32
    const width = Math.floor(range / moves.length)
    for (let i = 0; i < 128; i++) {
      const word = Math.floor(context.random() * range)
      if (!(word >= 0 && word < range)) throw RangeError('Expected random() in [0,1)')
      if (word < width * moves.length) return moves[Math.floor(word / width)]
    }
    throw Error('Random source repeatedly returned rejected words')
  }
}

export function createAgent(name: string): Agent {
  if (name === 'random') return new RandomAgent()
  throw new Error('Unknown agent: ' + name)
}
