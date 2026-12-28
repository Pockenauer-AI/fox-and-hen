import {
  applyMove,
  inspect,
  house,
  nodes,
  type GameState,
  type Move,
  type Side,
} from '../src/engine/index.ts'
import { win, code } from '../src/exact/schema.ts'
import { playRules as rules, type PlayVariant as Variant } from '../src/engine/repetition.ts'
import type { Translate, Word } from './language.ts'
import type { Decision } from './protocol.ts'
export function explanation(t: Translate, s: GameState, v: Variant, d: Decision) {
  const m = d.move
  if (!m) return t(d.assurance)
  const r = rules(v),
    child = applyMove(s, m, r),
    reply = inspect(child, r)
  const facts: string[] = []
  if (m.captures.length)
    facts.push(t(m.captures.length === 1 ? 'takenOne' : 'takenSeveral', m.captures.length))
  if (reply.result)
    facts.push(t(reply.result.reason === 'threefold' ? 'repeatReason' : reply.result.reason))
  else if (d.assurance === 'exact') {
    if (d.outcome === 'DRAW') facts.push(t('keepDraw'))
    else if (d.dtm) facts.push(d.outcome === win(s.turn) ? t('forceWin', d.dtm) : t('delay'))
  } else if (d.assurance === 'winning' && d.upper)
    facts.push(t(d.upper === 1 ? 'boundOne' : 'boundWin', d.upper))
  else if (d.assurance === 'safe') facts.push(t('noLoss'))
  else if (s.turn === 'hens') {
    if ((child.hens & house) > (s.hens & house) && !(nodes[m.from].bit & house)) facts.push(t('enters'))
    else if (nodes[m.path[0]].y < nodes[m.from].y) facts.push(t('advances'))
    if (v === 'D' && (s.hens & 7n) !== 7n && (child.hens & 7n) === 7n) facts.push(t('protectedRow'))
    if (!reply.moves.some((x) => x.captures.length)) facts.push(t('quietAfter'))
  }
  if (!facts.length)
    facts.push(
      d.assurance === 'estimate'
        ? t('favoured', d.depth)
        : t(reply.moves.length === 1 ? 'uniqueReply' : 'replyCount', reply.moves.length),
    )
  if (v === 'R' && d.engine === 'D') facts.push(t('transferred'))
  return facts.join(' ')
}
// This is a display scale, in each evaluator's own units. Positive always favours hens.
export function gauge(d?: Decision) {
  if (d?.assurance !== 'estimate' || !d.depth || d.score === undefined || !Number.isFinite(d.score))
    return
  const scale = d.engine === 'H6-noValue' ? 2200 : 250
  return 50 + 46 * Math.tanh(d.score / scale)
}
export function evaluation(d?: Decision): Word {
  if (d?.assurance === 'winning') return d.outcome === 'HEN_WIN' ? 'certifiedHens' : 'certifiedFoxes'
  if (d?.assurance === 'exact' && d.outcome) return d.outcome
  if (d?.assurance === 'safe') return 'safe'
  const mark = gauge(d)
  if (mark === undefined) return 'unrated'
  return mark > 59 ? 'henEdge' : mark < 41 ? 'foxEdge' : 'balanced'
}
export function compare(
  d: Decision,
  m: Move,
  side: Side,
): { key: Word; n?: number; change?: boolean } | undefined {
  if (!d.move) return
  const played = d.lines.find((x) => code(x.move) === code(m))
  if (d.assurance === 'exact') {
    if (code(d.move) === code(m)) return { key: 'exact' }
    if (!played?.outcome) return
    if (played.outcome !== d.outcome) return { key: 'change', change: true }
    if (played.dtm === d.dtm) return { key: 'exact' }
    if (d.dtm && played.dtm) return { key: 'changeDistance', n: Math.abs(played.dtm - d.dtm) }
  }
  if (d.assurance === 'estimate' && played?.score !== undefined && d.score !== undefined) {
    const n = (d.score - played.score) * (side === 'hens' ? 1 : -1)
    if (n >= 0) return n < 0.005 ? { key: 'best' } : { key: 'gap', n: +n.toFixed(2) }
  }
}
export function preferCompleted(previous?: Decision, next?: Decision) {
  if (!previous) return next
  if (!next) return previous
  const weight = (d: Decision) =>
    d.assurance === 'exact'
      ? 5
      : d.assurance === 'winning'
        ? 4
        : d.assurance === 'safe'
          ? 3
          : d.assurance === 'estimate'
            ? 2
            : d.assurance === 'bookMove'
              ? 1
              : 0
  if (weight(previous) > weight(next)) return previous
  if (
    previous.assurance === 'estimate' &&
    next.assurance === 'estimate' &&
    previous.engine === next.engine &&
    previous.depth > next.depth
  )
    return previous
  return next
}
