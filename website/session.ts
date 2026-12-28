import {
  createInitialState,
  deserializeState,
  serializeState,
  startPosition,
  positionKey,
  inspect,
  type GameState,
  type Side,
  type Move,
} from '../src/engine/index.ts'
import { code } from '../src/exact/schema.ts'
import { playRules as rules, type PlayVariant as Variant } from '../src/engine/repetition.ts'
import { begin, push, seek, type History } from '../src/ui/history.ts'

export const levels = ['beginner', 'easy', 'intermediate', 'hard', 'expert', 'master'] as const
export const styles = ['aggressive', 'optimal'] as const
export type Style = (typeof styles)[number]
export const engines = ['auto', 'classic', 'fast', 'neural', 'specialist'] as const
export const variants = ['R', 'D', 'F', 'E'] as const
export type Level = (typeof levels)[number]
export type Engine = (typeof engines)[number]
export type Config = {
  mode: 'local' | 'computer'
  side: Side | 'random'
  level: Level
  style: Style
  engine: Engine
  variant: Variant
  book: boolean
}
export type Preferences = {
  lang: 'en' | 'de'
  sound: boolean
  animation: boolean
  legal: boolean
  last: boolean
  coordinates: boolean
  analysisCoordinates: boolean
  confirm: boolean
  orientation: 'top' | 'bottom' | 'player'
  defaults: Config
  lesson: number
}
type OnlineFinish = { reason: 'resign'; winner: Side } | { reason: 'agreement'; winner: 'draw' }
export type Match = {
  onlineResult?: OnlineFinish
  config: Config
  human: Side
  history: History
  resigned?: Side
  date: number
}
export const initial: Preferences = {
  lang: 'en',
  sound: false,
  animation: true,
  legal: true,
  last: true,
  coordinates: false,
  analysisCoordinates: true,
  confirm: true,
  orientation: 'top',
  lesson: 0,
  defaults: {
    mode: 'computer',
    side: 'hens',
    level: 'intermediate',
    style: 'aggressive',
    engine: 'auto',
    variant: 'R',
    book: false,
  },
}
export const other = (s: Side): Side => (s === 'hens' ? 'foxes' : 'hens')
export const at = (h: History) => h.entries[h.index].state
export function fresh(
  config: Config,
  start = createInitialState(rules(config.variant)),
  rng = Math.random,
): Match {
  return {
    config,
    human: config.side === 'random' ? (rng() < 0.5 ? 'hens' : 'foxes') : config.side,
    history: begin(
      config.variant === 'R' && start.visits ? start : startPosition(start, rules(config.variant)),
    ),
    date: Date.now(),
  }
}
export const restart = (g: Match) => ({
  ...fresh(g.config, g.history.entries[0].state),
  human: g.human,
})
export const outcome = (g: Match) =>
  g.onlineResult ??
  (g.resigned
    ? { winner: other(g.resigned), reason: 'resign' as const }
    : inspect(at(g.history), rules(g.config.variant)).result)
export const auto = (g: Match) =>
  g.config.mode === 'computer' && at(g.history).turn !== g.human && !outcome(g)
export const play = (g: Match, m: Move): Match => {
  if (outcome(g)) throw Error('finished')
  return { ...g, history: push(g.history, m, rules(g.config.variant)) }
}
export function step(g: Match, delta: -1 | 1) {
  const h = g.history
  let i = h.index + delta
  if (g.onlineResult || g.resigned || !h.entries[i]) return g
  if (g.config.mode === 'computer') {
    while (h.entries[i].state.turn !== g.human && h.entries[i + delta]) i += delta
    if (delta < 0 && h.entries[i].state.turn !== g.human) return g
  }
  return { ...g, history: seek(h, i) }
}
export const recent = (h: History) =>
  h.entries.slice(Math.max(0, h.index - 8), h.index).map((x) => positionKey(x.state))
export function resign(g: Match): Match {
  if (outcome(g)) return g
  return {
    ...g,
    resigned: g.config.mode === 'computer' ? g.human : at(g.history).turn,
    history: { ...g.history, entries: g.history.entries.slice(0, g.history.index + 1) },
  }
}
export const limit = 2500
function check(value: unknown): asserts value {
  if (!value) throw Error('Invalid game')
}
function config(x: unknown): Config {
  check(x && typeof x === 'object')
  const a = x as Config
  check(
    ['computer', 'local'].includes(a.mode) &&
      ['random', 'hens', 'foxes'].includes(a.side) &&
      levels.includes(a.level) &&
      variants.includes(a.variant) &&
      (a.style === undefined || styles.includes(a.style)) &&
      engines.includes(a.engine ?? 'auto') &&
      typeof (a.book ?? false) === 'boolean',
  )
  return {
    mode: a.mode,
    side: a.side,
    level: a.level,
    style: a.style ?? 'aggressive',
    engine: a.engine ?? 'auto',
    book: a.book ?? false,
    variant: a.variant,
  }
}
export function parsePosition(text: string) {
  check(text.length <= 32)
  const s = deserializeState(text)
  check(!s.visits)
  return s
}
function parseStart(text: string, v: Variant) {
  if (v !== 'R') return parsePosition(text)
  check(text.length <= 85000)
  const s = deserializeState(text)
  check(s.visits && Object.keys(s.visits).length <= limit + 1 && serializeState(s) === text)
  return s
}
export function pack(g: Match, save = false) {
  const h = g.history
  return {
    format: 'fox-hen/2',
    config: g.config,
    human: g.human,
    start: serializeState(h.entries[0].state),
    moves: h.entries.slice(1, save ? undefined : h.index + 1).map((x) => code(x.move!)),
    index: h.index,
    resigned: g.resigned,
    onlineResult: g.onlineResult,
    date: g.date,
  }
}
export function unpack(doc: unknown): Match {
  const x = doc as ReturnType<typeof pack>
  check(
    (x?.format === 'fox-hen/1' || x?.format === 'fox-hen/2') &&
      typeof x.start === 'string' &&
      Array.isArray(x.moves) &&
      x.moves.length <= limit,
  )
  const cfg = config(x.config)
  // Preserve the opponent in saved games from before styles were introduced.
  if (x.config.style === undefined) cfg.style = 'optimal'
  check((x.human === 'hens' || x.human === 'foxes') && (cfg.side === 'random' || x.human === cfg.side))
  check(x.format !== 'fox-hen/1' || cfg.variant !== 'R')
  const history = begin(parseStart(x.start, cfg.variant)),
    r = rules(cfg.variant)
  for (const token of x.moves) {
    check(typeof token === 'string' && token.length <= 100)
    const state = at(history),
      m = inspect(state, r).moves.find((v) => code(v) === token)
    check(m)
    history.entries.push(push(begin(state), m, r).entries[1])
    history.index++
  }
  const index = x.index ?? history.index
  check(Number.isInteger(index) && index >= 0 && index <= history.index)
  const g: Match = {
    config: cfg,
    human: x.human,
    history: seek(history, index),
    date: Number.isSafeInteger(x.date) && x.date > 0 && x.date < 8640000000000000 ? x.date : Date.now(),
  }
  if (x.resigned !== undefined) {
    check(index === history.index && !outcome(g) && x.resigned === resign(g).resigned)
    g.resigned = x.resigned
  }
  // A room may resign out of turn. Never use an imported room declaration
  // to override the replayed rules, or to send anything back to the server.
  const recorded = x.onlineResult
  if (recorded != null) {
    check(cfg.mode === 'local' && index === history.index && !g.resigned)
    const actual = outcome(g)
    if (actual) check(actual.reason === recorded.reason && actual.winner === recorded.winner)
    else {
      check(
        (recorded.reason === 'resign' && ['hens', 'foxes'].includes(recorded.winner)) ||
          (recorded.reason === 'agreement' && recorded.winner === 'draw'),
      )
      g.onlineResult = { reason: recorded.reason, winner: recorded.winner } as OnlineFinish
    }
  }
  return g
}
export function importGame(text: string) {
  check(text.length < 350000)
  const g = unpack(JSON.parse(text))
  check(g.history.index === g.history.entries.length - 1)
  return g
}
export const key = 'fox-hen.site.v1'
export type Store = { prefs: Preferences; game: Match; archive: Match[]; error: boolean }
const readPrefs = (value: unknown): Preferences => {
  const p = { ...initial }
  if (!value || typeof value !== 'object') return p
  const x = value as Preferences
  for (const k of [
    'sound',
    'animation',
    'legal',
    'last',
    'coordinates',
    'analysisCoordinates',
    'confirm',
  ] as const)
    if (typeof x[k] === 'boolean') p[k] = x[k]
  if (x.lang === 'de') p.lang = x.lang
  if (['top', 'bottom', 'player'].includes(x.orientation)) p.orientation = x.orientation
  if (Number.isInteger(x.lesson) && x.lesson >= 0 && x.lesson <= 8) p.lesson = x.lesson
  if (x.defaults) p.defaults = config(x.defaults)
  return p
}
export function restore(get = () => localStorage.getItem(key)): Store {
  let prefs = initial,
    error = false,
    game: Match | undefined
  const archive: Match[] = []
  try {
    const raw = get()
    if (raw) {
      check(raw.length < 4_000_000)
      const x = JSON.parse(raw)
      check(x.version === 1 || (x.version === 2 && x.game && x.prefs))
      prefs = readPrefs(x.prefs)
      if (Array.isArray(x.archive))
        for (const item of x.archive.slice(0, 12)) {
          try {
            archive.push(unpack(item))
          } catch {
            error = true
          }
        }
      if (x.game) game = unpack(x.game)
    }
  } catch {
    error = true
  }
  return { prefs, error, archive, game: game ?? fresh(prefs.defaults) }
}
export function persist(
  prefs: Preferences,
  g: Match,
  list: Match[],
  write = (s: string) => localStorage.setItem(key, s),
) {
  try {
    if (g.history.entries.length > limit + 1) return false
    write(
      JSON.stringify({
        version: 2,
        prefs,
        game: pack(g, true),
        archive: list.slice(0, 12).map((x) => pack(x)),
      }),
    )
    return true
  } catch {
    return false
  }
}
export function archiveGame(list: Match[], g: Match) {
  return [g, ...list.filter((x) => x.date !== g.date)].slice(0, 12)
}
export function share(s: GameState, v: Variant) {
  return '#analysis?' + new URLSearchParams({ v: '2', rules: v, p: serializeState(s) })
}
export function shared(hash: string) {
  const p = new URLSearchParams(hash.split('?')[1]),
    variant = p.get('rules') as Variant
  check(
    (p.get('v') === '2' || (p.get('v') === '1' && variant !== 'R')) &&
      variants.includes(variant) &&
      p.has('p'),
  )
  return { variant, state: parseStart(p.get('p')!, variant) }
}
