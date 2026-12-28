import {
  applyMove,
  inspect,
  deserializeState,
  createInitialState,
  positionKey,
  type Side,
  type GameResult,
} from '../src/engine/index.ts'
import { code } from '../src/exact/schema.ts'
import { playRules, relevant } from '../src/engine/repetition.ts'
export const lifetime = 86400000
export const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
export const validCode = (s: unknown): s is string =>
  typeof s === 'string' && s.length === 20 && [...s].every((c) => alphabet.includes(c))
export const validToken = (s: unknown): s is string => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s)
export type Seat = 0 | 1
export const opposite = (side: Side): Side => (side === 'hens' ? 'foxes' : 'hens')
export type Finish =
  | GameResult
  | { reason: 'resign'; winner: Side }
  | { reason: 'agreement'; winner: 'draw' }
export type Board = {
  v: 1
  variant?: 'R'
  id: string
  rev: number
  match: number
  created: number
  expires: number
  host: Side
  start: string
  position: string
  moves: string[]
  result: Finish
  offer?: Seat
  again?: { by: Seat; swap: boolean }
}
export type Room = Board & { visits?: Readonly<Record<string, number>>; keys: [string, string?] }
export type Snapshot = Board & { seat: Seat; joined: boolean; connected: boolean; rejected?: boolean }
export function side(board: Board, seat: Seat) {
  return seat === 0 ? board.host : opposite(board.host)
}
export function start(id: string, key: string, host: Side, now: number): Room {
  const initial = positionKey(createInitialState())
  return {
    v: 1,
    variant: 'R',
    id,
    rev: 0,
    match: 1,
    created: now,
    expires: now + lifetime,
    host,
    start: initial,
    position: initial,
    moves: [],
    result: null,
    keys: [key],
  }
}
export function join(r: Room, digest: string): Room | undefined {
  if (r.keys[1] || r.keys[0] === digest) return
  return { ...r, keys: [r.keys[0], digest], rev: r.rev + 1 }
}
export function view(r: Room, seat: Seat, connected: boolean): Snapshot {
  const { keys, visits: _counts, ...state } = r
  return { ...state, seat, connected, joined: !!keys[1] }
}
export type Op = 'MOVE' | 'RESIGN' | 'OFFER' | 'DECLINE' | 'ACCEPT' | 'REMATCH' | 'AGAIN'
export function transition(r: Room, seat: Seat, input: unknown, now: number): Room | undefined {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    now >= r.expires ||
    !r.keys[1] ||
    !r.keys[seat]
  )
    return
  const q = input as Record<string, unknown>
  if (q.v !== 1 || q.id !== r.id || q.match !== r.match || q.rev !== r.rev) return
  const allowed = [
    'v',
    'id',
    'match',
    'rev',
    'op',
    q.op === 'MOVE' ? 'move' : q.op === 'REMATCH' ? 'swap' : 'op',
  ]
  if (Object.keys(q).some((k) => !allowed.includes(k))) return
  const next = { ...r, rev: r.rev + 1 }
  if (r.result) {
    if (q.op === 'REMATCH' && typeof q.swap === 'boolean' && !r.again)
      return { ...next, again: { by: seat, swap: q.swap } }
    if (q.op === 'DECLINE' && r.again && r.again.by !== seat) return { ...next, again: undefined }
    if (q.op === 'AGAIN' && r.again && r.again.by !== seat)
      return {
        ...next,
        match: r.match + 1,
        host: r.again.swap ? opposite(r.host) : r.host,
        position: r.start,
        visits: undefined,
        moves: [],
        result: null,
        again: undefined,
        offer: undefined,
      }
    return
  }
  const actor = side(r, seat)
  if (q.op === 'RESIGN')
    return { ...next, result: { winner: opposite(actor), reason: 'resign' }, offer: undefined }
  if (q.op === 'OFFER' && r.offer === undefined) return { ...next, offer: seat }
  if (r.offer !== undefined && r.offer !== seat) {
    if (q.op === 'ACCEPT')
      return { ...next, result: { winner: 'draw', reason: 'agreement' }, offer: undefined }
    if (q.op === 'DECLINE') return { ...next, offer: undefined }
  }
  if (q.op !== 'MOVE' || r.moves.length >= 2000 || typeof q.move !== 'string') return
  const rules = playRules(r.variant ?? 'D')
  const state = {
    ...deserializeState(r.position),
    visits: r.variant ? (r.visits ?? { [r.position]: 1 }) : undefined,
  }
  if (state.turn !== actor) return
  const m = inspect(state, rules).moves.find((m) => code(m) === q.move)
  if (!m) return
  const after = relevant(applyMove(state, m, rules))
  return {
    ...next,
    moves: [...r.moves, q.move],
    position: positionKey(after),
    visits: after.visits,
    result: inspect(after, rules).result,
    offer: undefined,
  }
}
