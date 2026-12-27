import { RandomAgent, type Agent, type AgentContext } from './Agent.ts'
import { isLegalMove, positionKey, type Rules, type Move, type GameState } from '../engine/index.ts'
import { approved, type Verified } from '../exact/check.ts'
import { code, variant } from '../exact/schema.ts'

export class TablebaseAgent implements Agent {
  readonly name = 'tablebase'
  readonly #table: Verified | undefined
  readonly #fallback: Agent
  constructor(table?: Verified, fallback: Agent = new RandomAgent()) {
    if (table && !approved(table)) throw Error('Table was not verified')
    this.#table = table
    this.#fallback = fallback
  }
  query(s: GameState, r: Rules) {
    if (!this.#table || s.visits || variant(r) !== this.#table.variant) return undefined
    return this.#table.lookup(positionKey(s))
  }
  selectMove(state: GameState, moves: readonly Move[], context: AgentContext): Move | Promise<Move> {
    context.signal?.throwIfAborted()
    const c = this.query(state, context.rules)
    const checked = (move: Move) => {
      context.signal?.throwIfAborted()
      const actual = moves.find((m) => code(m) === code(move))
      if (!actual || !isLegalMove(state, actual, context.rules)) throw Error('Missing or illegal move')
      return actual
    }
    if (c) {
      if (!c.choice) throw Error('Terminal tablebase state')
      const m = moves.find((x) => code(x) === c.choice)
      if (!m) throw Error('Certified action missing')
      return checked(m)
    }
    const m = this.#fallback.selectMove(state, moves, context)
    return 'then' in m ? m.then(checked) : checked(m)
  }
}
