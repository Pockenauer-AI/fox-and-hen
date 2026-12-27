import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { applyMove, deserializeState, inspect, type Move } from '../../src/engine/index.ts'
import { code } from '../../src/exact/schema.ts'
import { label } from '../../src/ui/Board.tsx'
import { Surface, notation, route, Glyph } from '../common.tsx'
import { useText, type Word } from '../language.ts'
import { loadTable } from '../evidence.ts'
import { release } from '../release.ts'
import type { Preferences } from '../session.ts'
import { choices, defenses, kinds, grades, distance, type Puzzle, type Lookup } from './logic.ts'
import { daily, utcDay, empty, streak, type Progress } from './progress.ts'
import { catalogueHash } from './hash.ts'
const size = 384
async function open() {
  const [response, table] = await Promise.all([
    fetch(new URL('./catalogue.json', import.meta.url), { signal: AbortSignal.timeout(10000) }),
    loadTable(() => {}),
  ])
  if (!response.ok) throw Error()
  const buf = await response.arrayBuffer()
  if (
    Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf)), (x) =>
      x.toString(16).padStart(2, '0'),
    ).join('') !== catalogueHash
  )
    throw Error()
  const book = JSON.parse(new TextDecoder().decode(buf))
  if (book.version !== 1 || book.source !== release.sha.table || book.puzzles.length !== size)
    throw Error()
  return { puzzles: book.puzzles as Puzzle[], lookup: table.lookup }
}
type Props = {
  prefs: Preferences
  saving: boolean
  progress: Progress
  update: Dispatch<SetStateAction<Progress>>
}
export default function Puzzles(props: Props) {
  const t = useText(),
    [data, set] = useState<Awaited<ReturnType<typeof open>>>(),
    [error, fail] = useState(false)
  useEffect(() => {
    let alive = true
    open().then(
      (d) => {
        if (alive) set(d)
      },
      () => {
        if (alive) fail(true)
      },
    )
    return () => {
      alive = false
    }
  }, [])
  return data && !error ? (
    <Catalogue {...data} {...props} fail={() => fail(true)} />
  ) : (
    <main className="layout" tabIndex={-1}>
      <section role="status">{t(error ? 'puzzleMissing' : 'loading')}</section>
    </main>
  )
}
function Catalogue({
  puzzles,
  lookup,
  fail,
  ...props
}: Props & { puzzles: Puzzle[]; lookup: Lookup; fail: () => void }) {
  const { prefs, progress: p, update, saving } = props,
    t = useText()
  const [day, setDay] = useState(() => utcDay()),
    today = daily(day, size)
  const [id, pick] = useState(today),
    [epoch, bump] = useState(0),
    [kind, category] = useState(''),
    [grade, level] = useState(''),
    [reset, ask] = useState(false)
  const puzzle = puzzles[id],
    isDaily = id === today
  useEffect(() => {
    const timer = setInterval(() => setDay(utcDay()), 15000)
    return () => clearInterval(timer)
  }, [])
  function choose(i: number) {
    pick(i)
    bump((e) => e + 1)
    ask(false)
    update((x) => ({ ...x, last: i }))
    window.scrollTo(0, 0)
  }
  const list = puzzles.flatMap((x, i) =>
    (!kind || x.k === kind) && (!grade || String(x.g) === grade) ? [i] : [],
  )
  const remaining = list.filter((i) => !p.solved.includes(i) && !p.reveals.includes(i))
  const next = list.find((i) => i > id) ?? list[0]
  const independent = p.solved.filter((i) => !p.hints.includes(i) && !p.reveals.includes(i)).length
  const status = (i: number) =>
    p.reveals.includes(i)
      ? t('shown')
      : p.solved.includes(i)
        ? t(p.hints.includes(i) ? 'puzzleAssisted' : 'puzzleDone')
        : ''
  const date = new Date(day * 86400000).toLocaleDateString(prefs.lang, {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  function record(field: 'attempts' | 'reveals' | 'hints' | 'solved') {
    update((x) => {
      const add = (a: number[], v = id) => (a.includes(v) ? a : [...a, v])
      return {
        ...x,
        last: id,
        attempts: add(x.attempts),
        recent: [id, ...x.recent.filter((i) => i !== id)].slice(0, 6),
        [field]: add(x[field]),
        days:
          field === 'solved' && daily(utcDay(), size) === id
            ? add(x.days, utcDay()).slice(-4000)
            : x.days,
      }
    })
  }
  const root = useMemo(() => deserializeState(puzzle.s), [puzzle])
  return (
    <main className="layout puzzlePage" tabIndex={-1}>
      <Exercise key={epoch} {...{ root, lookup, puzzle, prefs, record, fail }} />
      <aside>
        <section className="stack status">
          <div className="eyebrow">
            {isDaily ? t('dailyPuzzle') + ' · ' + date : t('puzzles')} · #{id + 1}
          </div>
          <h1>{t(puzzle.k)}</h1>
          <strong>
            {t(grades[puzzle.g])} · {t(root.turn === 'hens' ? 'henTurn' : 'foxTurn')}
          </strong>
          <p>
            {t(
              distance(puzzle.k)
                ? 'goalTime'
                : puzzle.k === 'henAttack'
                  ? 'goalAttack'
                  : puzzle.k === 'multiPath'
                    ? 'goalMulti'
                    : puzzle.d === null
                      ? 'goalDraw'
                      : 'goalWin',
              puzzle.d ?? 0,
            )}
          </p>
          {status(id) && <strong>{status(id)}</strong>}
          <button className="primary" disabled={!list.length} onClick={() => choose(next)}>
            {t('nextPuzzle')}
          </button>
        </section>
        <section className="stack">
          <h2>{t('findPuzzle')}</h2>
          <div className="filters">
            <label>
              {t('puzzleType')}
              <select value={kind} onChange={(e) => category(e.target.value)}>
                <option value="">{t('anyPuzzle')}</option>
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {t(k)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('puzzleLevel')}
              <select value={grade} onChange={(e) => level(e.target.value)}>
                <option value="">{t('anyPuzzle')}</option>
                {grades.map((g, i) => (
                  <option key={g} value={i}>
                    {t(g)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="actions">
            <button
              disabled={!list.length}
              onClick={() => choose(list[Math.floor(Math.random() * list.length)])}
            >
              {t('randomPuzzle')} ({list.length})
            </button>
            <button
              disabled={!remaining.length}
              onClick={() => choose(remaining.find((i) => i !== id) ?? id)}
            >
              {t('retryPuzzle')} ({remaining.length})
            </button>
            {p.last !== undefined && p.last !== id && (
              <button onClick={() => choose(p.last!)}>
                {t('resume')} #{p.last + 1}
              </button>
            )}
            {!isDaily && <button onClick={() => choose(today)}>{t('dailyAgain')}</button>}
          </div>
        </section>
        <section className="stack">
          <h2>{t('puzzleProgress', p.solved.length, size, independent)}</h2>
          <progress value={p.solved.length} max={size} aria-label={t('puzzles')} />
          <p>
            {p.days.includes(day) && t('dailyDone') + ' · '}
            {t('dailyStreak', streak(p.days, day))}
          </p>
          {!saving && <a href="#settings">{t('puzzleMemory')}</a>}
          {!!p.recent.length && (
            <div className="actions">
              {t('puzzleHistory')}
              {p.recent.map((i) => (
                <button key={i} title={status(i)} onClick={() => choose(i)}>
                  #{i + 1}
                </button>
              ))}
            </div>
          )}
          {reset ? (
            <div className="actions">
              <button onClick={() => ask(false)}>{t('cancel')}</button>
              <button
                onClick={() => {
                  update(empty())
                  ask(false)
                  bump((e) => e + 1)
                }}
              >
                {t('delete')}
              </button>
            </div>
          ) : (
            <button onClick={() => ask(true)}>{t('clearPuzzle')}</button>
          )}
        </section>
      </aside>
    </main>
  )
}
function Exercise({
  root,
  puzzle,
  lookup,
  prefs,
  record,
  fail,
}: {
  root: ReturnType<typeof deserializeState>
  puzzle: Puzzle
  lookup: Lookup
  prefs: Preferences
  record: (k: 'attempts' | 'hints' | 'reveals' | 'solved') => void
  fail: () => void
}) {
  const t = useText(),
    [state, set] = useState(root),
    [last, mark] = useState<Move>(),
    [clear, reset] = useState(0)
  const [message, tell] = useState<Word>(),
    [number, put] = useState(0),
    [guide, show] = useState<number[]>(),
    [line, solution] = useState<Move[]>([]),
    [done, finish] = useState(false)
  const waiting = !done && state.turn !== root.turn
  const options = useMemo(() => {
    if (done || waiting) return []
    try {
      return choices(state, puzzle.k, lookup)
    } catch {
      return []
    }
  }, [state, puzzle, lookup, done, waiting])
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(
      () => {
        try {
          const reply = defenses(state, lookup)[0]
          mark(reply)
          set(applyMove(state, reply))
          tell('goOn')
        } catch {
          fail()
        }
      },
      prefs.animation ? 650 : 150,
    )
    return () => clearTimeout(timer)
  }, [state, waiting, prefs.animation, lookup])
  if (!waiting && !done && !options.length) return <section role="alert">{t('puzzleMissing')}</section>
  function move(m: Move) {
    const answer = options.find((a) => code(a.move) === code(m))
    if (!answer) return fail()
    record('attempts')
    show(undefined)
    if (!answer.correct) {
      put((answer.dtm ?? 0) + 1)
      tell(
        answer.preserves
          ? distance(puzzle.k)
            ? 'slowWin'
            : 'tryMulti'
          : answer.label === 'DRAW'
            ? 'tryDraw'
            : 'tryLoss',
      )
      reset((i) => i + 1)
      return
    }
    set(answer.child)
    mark(m)
    if (distance(puzzle.k) && !inspect(answer.child).result) tell('replying')
    else {
      finish(true)
      record('solved')
      tell('puzzleDone')
    }
  }
  function reveal() {
    try {
      let s = state
      const moves: Move[] = []
      do {
        const m =
          s.turn === root.turn
            ? choices(s, puzzle.k, lookup).find((a) => a.correct)!.move
            : defenses(s, lookup)[0]
        moves.push(m)
        s = applyMove(s, m)
        if (moves.length > 13) throw Error()
      } while (distance(puzzle.k) && !inspect(s).result)
      record('reveals')
      solution(moves)
      show(route(moves[0]))
      tell('shown')
      reset((i) => i + 1)
    } catch {
      fail()
    }
  }
  const locked = waiting || done || line.length > 0
  return (
    <div className="board-area">
      <Surface
        prefs={prefs}
        variant="D"
        player={root.turn}
        state={state}
        clear={clear}
        last={last}
        onMove={locked ? undefined : move}
        guide={guide}
      />
      <div className="toolbar">
        <button
          disabled={locked}
          onClick={() => {
            const m = options.find((x) => x.correct)!.move
            record('hints')
            show([m.from])
            tell('hintStart')
            reset((i) => i + 1)
          }}
        >
          <Glyph name="bulb" />
          {t('hint')}
        </button>
        <button
          onClick={() => {
            set(root)
            mark(undefined)
            show(undefined)
            tell(undefined)
            finish(false)
            solution([])
            reset((i) => i + 1)
          }}
        >
          {t('restart')}
        </button>
        <button disabled={locked} onClick={reveal}>
          {t('reveal')}
        </button>
      </div>
      <section className="stack puzzleFeedback" role="status">
        <strong>
          {message
            ? t(message, message === 'hintStart' ? label(guide![0]) : number)
            : t(root.turn === 'hens' ? 'henTurn' : 'foxTurn')}
        </strong>
        {!!line.length && (
          <ol>
            {line.map((m, i) => (
              <li key={i}>{notation(m)}</li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}
