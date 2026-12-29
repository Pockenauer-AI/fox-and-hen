import type { GameState, Move } from '../src/engine/index.ts'
import { hashState } from '../src/engine/index.ts'
import { type Outcome } from '../src/exact/schema.ts'
import { playRules as rules, type PlayVariant as Variant } from '../src/engine/repetition.ts'
import type { Engine, Level } from './session.ts'
export const clocks = { beginner: 0, easy: 20, intermediate: 100, hard: 250, expert: 700, master: 3000 }
export type EngineName = Engine | 'certified'
export type Job = {
  kind: 'move' | 'hint' | 'analyse' | 'deep' | 'review' | 'control'
  state: GameState
  variant: Variant
  level?: Level
  style?: 'aggressive' | 'optimal'
  engine?: EngineName
  ms?: number
  nodes?: number
  book?: boolean
  recent?: string[]
  seed?: number
}
// Only playing opponents may opt out. The control job exercises assisted
// move selection with the same level, engine and search limits as live play.
export function strengthPolicy(j: Job) {
  const level = j.level ?? 'expert'
  const casual =
    j.kind === 'move' &&
    j.engine !== 'certified' &&
    (level === 'beginner' || level === 'easy' || level === 'intermediate')
  return {
    assisted: !casual,
    random: casual && level === 'beginner',
    simple: casual && level === 'easy',
    depth: casual ? (level === 'intermediate' ? 3 : 1) : 32,
  }
}
export type SourceState =
  | 'notRequested'
  | 'loading'
  | 'verifying'
  | 'ready'
  | 'outside'
  | 'unsupportedRules'
  | 'verificationFailed'
  | 'networkFailed'
export type Assurance =
  | 'exact'
  | 'winning'
  | 'safe'
  | 'estimate'
  | 'bookMove'
  | 'unsupported'
  | 'fallback'
  | 'simple'
export type Line = { move: Move; pv: Move[]; score?: number; outcome?: Outcome; dtm?: number | null }
export type Decision = {
  practical?: 'initiative'
  risk?: 'Intentional practical risk'
  assurance: Assurance
  engine: string
  move?: Move
  lines: Line[]
  pv: Move[]
  elapsed: number
  depth: number
  visits: number
  outcome?: Outcome
  dtm?: number | null
  upper?: number
  score?: number
  proof?: string
  source: SourceState
  hits: number
  limited?: boolean
  historyLimited?: boolean
}
// Use the shared monotonic epoch across document and worker time origins.
export const now = () => performance.timeOrigin + performance.now()
export type Request = { id: number; hash: string; job: Job; deadline?: number }
export type Response = {
  id: number
  hash: string
  source?: SourceState
  result?: Decision
  error?: boolean
  partial?: Decision
}
export const fingerprint = (j: Job) => hashState(j.state, rules(j.variant))
export const compatible = (msg: Response, req: Request) =>
  msg.id === req.id && msg.hash === req.hash && msg.hash === fingerprint(req.job)
