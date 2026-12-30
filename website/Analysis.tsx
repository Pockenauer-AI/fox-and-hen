import { useEffect, useRef, useState } from 'react'
import {
  inspect,
  positionKey,
  serializeState,
  createInitialState,
  type Move,
  type GameState,
} from '../src/engine/index.ts'
import { reason } from './Result.tsx'
import { descend } from '../src/engine/repetition.ts'
import { code } from '../src/exact/schema.ts'
import { playRules as rules, type PlayVariant as Variant } from '../src/engine/repetition.ts'
import { begin, push, seek, type History } from '../src/ui/history.ts'
import { Badge, Icon } from '../src/ui/Art.tsx'
import { useText } from './language.ts'
import { useMachine } from './useMachine.ts'
import { Assessment, ReviewPlot, score, type Report } from './Assessment.tsx'
import { explanation, evaluation, compare, preferCompleted } from './explain.ts'
import { type Job, type Decision, type EngineName } from './protocol.ts'
import { fresh, at, recent, type Match, type Preferences } from './session.ts'
import { Editor, Sharing, editCell, type Draft } from './Editor.tsx'
import { HistoryPanel, notation, route, Pager, Toggle, Surface, Glyph } from './common.tsx'

const times = { quick: 120, standard: 700, deep: 3000, customTime: 0 }
const presets = Object.keys(times) as (keyof typeof times)[]
type Props = {
  source: Match
  index: number
  invalid?: boolean
  prefs: Preferences
  paused: boolean
  setup: (s: GameState, v: Variant) => void
}
export function Analysis({ source, index, invalid, prefs, setup, paused }: Props) {
  const t = useText(),
    machine = useMachine()
  const [g, set] = useState(source),
    [cursor, go] = useState(index),
    [branch, explore] = useState<History>()
  const [draft, edit] = useState<Draft>(),
    [bad, warn] = useState(invalid)
  const [preset, pick] = useState<keyof typeof times>('quick'),
    [certified, requireProof] = useState(false)
  const [custom, clock] = useState(1500),
    [nodes, ceiling] = useState(5000000),
    [book, read] = useState(false),
    [ids, label] = useState(false)
  const [batch, count] = useState<number>(),
    [completed, finish] = useState(false),
    [selected, select] = useState(false),
    [clear, reset] = useState(0)
  const [reports, record] = useState<Report[]>([])
  const cache = useRef(new Map<string, Decision>())
  const [single, save] = useState<{ key: string; d: Decision }>()
  const [preview, mark] = useState<Move>()
  const h = g.history,
    entry = h.entries[cursor],
    s = branch ? at(branch) : entry.state,
    v = g.config.variant,
    r = rules(v)
  const end = inspect(s, r).result,
    played = cursor < h.index ? h.entries[cursor + 1].move : undefined
  const ms = times[preset] || Math.max(1, Math.min(custom, 30000))
  const engine: EngineName = certified ? 'certified' : v === 'R' ? 'auto' : 'classic'
  const live = branch
    ? { entries: [...h.entries.slice(0, cursor), ...branch.entries], index: cursor + branch.index }
    : seek(h, cursor)
  const job = (hist: History, time = ms): Job => ({
    kind: time >= 3000 ? 'deep' : 'analyse',
    state: at(hist),
    variant: v,
    engine,
    book: !certified && book,
    ms: time,
    nodes: Math.max(1, Math.min(nodes, 5000000)),
    recent: recent(hist),
  })
  const key = (x: Job) =>
    JSON.stringify([v, serializeState(x.state), x.recent, x.engine, x.ms, x.nodes, x.book])
  const id = key(job(live)) + '|' + preset + '|' + cursor + '|' + (branch?.index ?? 0)
  const report = branch ? undefined : reports.find((x) => x.index === cursor)?.d
  // A budget change is allowed to refine the same question. Position, branch,
  // evaluator, rules, recent history and limits other than time must still match.
  const scope = key(job(live, 0)) + '|' + cursor + '|' + (branch?.index ?? 0)
  const retained = single?.key === scope ? single.d : report
  const d = preferCompleted(
    retained,
    batch === undefined && !machine.error ? machine.result : undefined,
  )
  const suggestion = preview ?? d?.move
  const show = (a: Decision, k: string) => {
    if (!a.limited && a.assurance !== 'fallback') {
      const entries = cache.current
      if (entries.size >= 250) entries.delete(entries.keys().next().value!)
      entries.set(k, a)
    }
  }
  function stop() {
    machine.stop()
    count(undefined)
    save(undefined)
    mark(undefined)
    reset((n) => n + 1)
    select(false)
  }
  function retain() {
    stop()
    if (d) save({ key: scope, d })
  }
  // Reset the old review in the same update as the new settings. Otherwise
  // the quick analysis can see a stale report, skip its request and go blank.
  function changeAnalysis() {
    stop()
    record([])
    finish(false)
  }
  function focus(j: number) {
    stop()
    go(j)
    explore(undefined)
    edit(undefined)
  }
  function line(moves: Move[], step = 1) {
    stop()
    let next = branch ?? begin(s)
    for (const m of moves) next = push(next, m, r)
    explore(seek(next, (branch?.index ?? 0) + step))
  }
  function jump(i: number) {
    stop()
    explore(i && branch ? seek(branch, i) : undefined)
  }
  function load(next: Match) {
    focus(next.history.index)
    set(next)
    warn(false)
    record([])
    finish(false)
    requireProof(false)
    read(false)
    window.history.replaceState(null, '', '#analysis')
  }
  function analyze(useCache = false) {
    retain()
    const found = useCache ? cache.current.get(key(job(live))) : undefined
    if (found) save({ key: scope, d: preferCompleted(d, found)! })
    else
      machine.run(job(live), (a) => {
        show(a, key(job(live)))
        save({ key: scope, d: preferCompleted(d, a)! })
      })
  }
  useEffect(() => {
    if (paused) {
      retain()
      return
    }
    if (draft || batch !== undefined) return
    if (preset === 'quick' && !bad && !report) analyze(true)
  }, [id, paused, draft !== undefined, bad])
  useEffect(() => {
    if (machine.error) count(undefined)
  }, [machine.error])
  function review(time: number) {
    focus(0)
    record([])
    finish(false)
    function next(i: number) {
      if (i > h.index) {
        count(undefined)
        finish(true)
        machine.stop()
        return
      }
      const req = { ...job(seek(h, i), time), kind: 'review' as const },
        k = key(req)
      const found = cache.current.get(k)
      count(i)
      const done = (a: Decision) => {
        show(a, k)
        record((list) => [...list, { index: i, d: a }])
        next(i + 1)
      }
      if (found) done(found)
      else machine.run(req, done)
    }
    next(0)
  }
  const rating = d && played && compare(d, played, s.turn)
  const view = branch ? branch.entries[branch.index] : entry
  const here = branch ? { ...g, history: live, resigned: undefined, onlineResult: undefined } : g
  const customStart = positionKey(h.entries[0].state) !== positionKey(createInitialState())
  const focusBoard = () => document.querySelector('.board-area')?.scrollIntoView({ block: 'nearest' })
  return (
    <main className="layout study" tabIndex={-1}>
      <div className="board-area">
        <Surface
          prefs={{ ...prefs, coordinates: prefs.analysisCoordinates }}
          player={g.config.mode === 'computer' ? g.human : undefined}
          variant={v}
          state={s}
          onMove={draft || end ? undefined : (m) => line([m])}
          last={view.move}
          ids={ids}
          clear={clear}
          onSelection={(_depth, _state, chosen) => select(!!chosen)}
          draft={draft?.p}
          edit={draft ? (i) => edit(editCell(draft, i)) : undefined}
          guide={
            draft
              ? draft.from === undefined
                ? undefined
                : [draft.from]
              : !selected && suggestion
                ? route(suggestion)
                : undefined
          }
          variation={!!branch}
        />
        {!draft && (
          <div className="toolbar">
            {branch ? (
              <>
                <button onClick={() => jump(0)}>
                  <Icon name="undo" />
                  {t('root')}
                </button>
                <button
                  disabled={!!end}
                  title={t('fromHere')}
                  aria-label={t('fromHere')}
                  onClick={() => setup(s, v)}
                >
                  <Icon name="play" />
                </button>
                <Pager index={branch.index} total={branch.entries.length - 1} go={jump} />
              </>
            ) : (
              <>
                <button
                  aria-expanded={false}
                  onClick={() => {
                    stop()
                    edit({ p: s, variant: v, tool: 'relocate' })
                  }}
                >
                  <Glyph name="edit" />
                  {t('edit')}
                </button>
                <button disabled={!!end} onClick={() => setup(s, v)}>
                  <Icon name="play" />
                  {t('fromHere')}
                </button>
              </>
            )}
          </div>
        )}
      </div>
      <aside>
        {v === 'R' && (
          <p className="minor">
            {t(
              Object.keys(s.visits!).length === 1 && s.visits![positionKey(s)] === 1
                ? 'freshHistory'
                : 'knownHistory',
            )}
          </p>
        )}
        {draft ? (
          <Editor
            draft={draft}
            set={edit}
            close={() => edit(undefined)}
            apply={(s, variant) => load(fresh({ ...g.config, variant }, s))}
          />
        ) : (
          <>
            <section className="status evaluationBox">
              <div className="turn">
                <Badge side={s.turn} size={39} />
                <div>
                  <h1>{t(branch ? 'variation' : h.index ? 'review' : 'analysisTitle')}</h1>
                  <p>
                    {end ? t('terminal') : t(s.turn === 'hens' ? 'henTurn' : 'foxTurn')} · {t(v)}
                    {branch ? ' · ' + branch.index : h.index ? ' · ' + cursor + '/' + h.index : ''}
                  </p>
                </div>
              </div>
              {bad && (
                <p className="problem" role="alert">
                  {t('invalid')}
                </p>
              )}
              {customStart && <p className="minor">{t('customNote')}</p>}
              {end ? (
                <div className="assessment" role="status">
                  <strong>
                    {t(end.winner === 'hens' ? 'henWin' : end.winner === 'foxes' ? 'foxWin' : 'draw')}
                  </strong>
                  <p>{t(reason(end))}</p>
                </div>
              ) : (
                <Assessment d={d} busy={machine.busy} side={s.turn} />
              )}
              {machine.error && (
                <p className="problem" role="alert">
                  {t('taskError')}
                </p>
              )}
              {v === 'R' && d?.engine === 'D' && <p className="minor">{t('transferred')}</p>}
              {d?.historyLimited && <p className="minor">{t('conditional')}</p>}
              {d?.limited && (
                <p className="problem">
                  {t(
                    d.source === 'networkFailed' || d.source === 'verificationFailed'
                      ? d.source
                      : 'limited',
                  )}
                </p>
              )}
              {!end && (
                <div className="controls">
                  <select
                    aria-label={t('duration')}
                    value={preset}
                    onChange={(e) => {
                      retain()
                      pick(e.target.value as keyof typeof times)
                    }}
                  >
                    {presets.map((k) => (
                      <option key={k} value={k}>
                        {t(k)}
                        {times[k] ? ' · ' + times[k] + ' ms' : ''}
                      </option>
                    ))}
                  </select>
                  {machine.busy ? (
                    <button
                      onClick={() => {
                        retain()
                      }}
                    >
                      <Glyph name="stop" />
                      {t('stop')}
                    </button>
                  ) : (
                    <button className="primary" onClick={() => analyze()}>
                      <Icon name="analysis" />
                      {t('analyze')}
                    </button>
                  )}
                </div>
              )}
              {preset === 'customTime' && (
                <label className="setting">
                  {t('time')}
                  <input
                    type="number"
                    min={1}
                    max={30000}
                    value={custom}
                    onChange={(e) => {
                      retain()
                      clock(Math.min(30000, Math.max(1, +e.target.value)))
                    }}
                  />
                </label>
              )}
              {d && !end && (
                <p className="minor">
                  {machine.busy && batch === undefined ? t('searching') + ' · ' : ''}
                  {d.depth ? t('depth', d.depth) + ' · ' : ''}
                  {Math.round(d.elapsed)} ms
                </p>
              )}
              {batch !== undefined && <p>{t('reviewCount', batch, h.index + 1)}</p>}
            </section>
            {!!h.index && !branch && (
              <section className="stack comparison">
                <Pager index={cursor} total={h.index} go={focus} />
                {played ? (
                  <div>
                    <strong>
                      {t('played')} · {cursor + 1}. {notation(played)}
                    </strong>
                    {d?.move && (
                      <p>
                        {t('alternative')} · {notation(d.move)}
                      </p>
                    )}
                    {rating && <p className="finding">{t(rating.key, rating.n ?? 0)}</p>}
                  </div>
                ) : (
                  <b>
                    {g.onlineResult
                      ? t(reason(g.onlineResult))
                      : g.resigned
                        ? t(g.resigned === 'hens' ? 'resignHens' : 'resignFoxes')
                        : t('end')}
                  </b>
                )}
              </section>
            )}
            {!end && (
              <Suggestions
                d={d}
                preview={suggestion}
                mark={(move) => {
                  reset((x) => x + 1)
                  select(false)
                  mark(move)
                  if (window.matchMedia('(max-width:880px)').matches)
                    document.querySelector('.board-area')?.scrollIntoView({ block: 'start' })
                }}
                s={s}
                v={v}
                line={(moves, step) => {
                  line(moves, step)
                  focusBoard()
                }}
              />
            )}
            <section className="studyTools">
              <Sharing state={s} game={here} load={load} />
              <details>
                <summary>{t('advanced')}</summary>
                <Toggle
                  name="certified"
                  value={certified}
                  set={(x) => {
                    changeAnalysis()
                    requireProof(x)
                  }}
                />
                <label className="setting">
                  {t('budget')}
                  <input
                    type="number"
                    min={1}
                    max={5000000}
                    value={nodes}
                    onChange={(e) => {
                      const next = Math.min(5000000, Math.max(1, +e.target.value))
                      if (next === nodes) return
                      changeAnalysis()
                      ceiling(next)
                    }}
                  />
                </label>
                {(v === 'D' || v === 'R') && engine !== 'certified' && (
                  <Toggle
                    name="book"
                    value={book}
                    set={(x) => {
                      changeAnalysis()
                      read(x)
                    }}
                  />
                )}
                <Toggle name="ids" value={ids} set={label} />
                <p className="minor">
                  {t('sources')} · {t(machine.busy ? machine.source : (d?.source ?? 'notRequested'))}
                </p>
                <p className="minor">{t('trusted')}</p>
                {d && (
                  <p>
                    {['rules', 'book', 'certified'].includes(d.engine)
                      ? t(
                          d.engine === 'rules'
                            ? 'variant'
                            : d.engine === 'book'
                              ? 'bookMove'
                              : 'certified',
                        )
                      : d.engine}{' '}
                    · {t('visits', d.visits)}
                    {d.proof && <code>{d.proof}</code>}
                  </p>
                )}
              </details>
            </section>
            {!!h.index && (
              <>
                <section className="stack">
                  <h2>{t('reviewAll')}</h2>
                  <p className="minor">{t('reviewNote')}</p>
                  <div className="actions">
                    <button disabled={batch !== undefined} onClick={() => review(times.quick)}>
                      {t('reviewFast')}
                    </button>
                    <button disabled={batch !== undefined} onClick={() => review(times.deep)}>
                      {t('reviewDeep')}
                    </button>
                  </div>
                  {batch !== undefined && (
                    <>
                      <progress max={h.index + 1} value={batch} aria-label={t('reviewAll')} />
                      <button onClick={stop}>{t('stop')}</button>
                    </>
                  )}
                  {completed && <p>{t('complete')}</p>}
                  <Timeline reports={reports} h={h} go={focus} />
                </section>
                <HistoryPanel
                  history={h}
                  index={cursor}
                  go={(i) => {
                    focus(i)
                    window.scrollTo(0, 0)
                  }}
                  analysis
                />
              </>
            )}
          </>
        )}
      </aside>
    </main>
  )
}
function Suggestions({
  d,
  s,
  v,
  line,
  preview,
  mark,
}: {
  d?: Decision
  s: GameState
  v: Variant
  line: (moves: Move[], step?: number) => void
  preview?: Move
  mark: (m?: Move) => void
}) {
  const t = useText(),
    moves = inspect(s, rules(v)).moves
  const [all, toggle] = useState(false)
  useEffect(() => toggle(false), [s])
  const rows = d && d.assurance !== 'fallback' ? d.lines : []
  const repeats = (m: Move) =>
    v === 'R' && inspect(descend(s, m), rules(v)).result?.reason === 'threefold'
  const extras = moves.filter((m) => !rows.some((x) => code(x.move) === code(m)))
  const selected = (m: Move) => !!preview && code(preview) === code(m)
  const shown = all ? rows : rows.slice(0, 3)
  const chosen = rows.find((x) => selected(x.move))
  const pv = chosen?.pv
  const comparable = rows.every((x) => x.outcome !== undefined || x.score !== undefined)
  return (
    <section className="stack suggestions">
      <h2>{t('moves')}</h2>
      <p className="minor">{t('previewNote')}</p>
      {!!rows.length && (
        <div>
          {shown.map((a, i) => (
            <button
              key={code(a.move)}
              className="option"
              aria-pressed={selected(a.move)}
              onClick={() => mark(a.move)}
            >
              {comparable && <small>{i + 1}.</small>}
              <b>{notation(a.move)}</b>
              <span>
                {repeats(a.move)
                  ? t('threefold')
                  : a.outcome
                    ? t(a.outcome) + (a.dtm ? ' · ' + a.dtm : '')
                    : a.score !== undefined
                      ? score(a.score)
                      : t(d!.assurance)}
              </span>
              {selected(a.move) && <Glyph name="next" />}
            </button>
          ))}
        </div>
      )}
      {all && !!extras.length && (
        <div>
          <p className="minor">{t('unranked')}</p>
          {extras.map((m) => (
            <button className="option" aria-pressed={selected(m)} key={code(m)} onClick={() => mark(m)}>
              <b>{notation(m)}</b>
              {repeats(m) && <span>{t('threefold')}</span>}
            </button>
          ))}
        </div>
      )}
      {preview && (
        <button className="explore" onClick={() => line([preview])}>
          <Glyph name="next" />
          {t('addVariation', notation(preview))}
        </button>
      )}
      {preview && repeats(preview) ? (
        <p>{t('repeatReason')}</p>
      ) : (
        d?.move && selected(d.move) && <p>{explanation(t, s, v, d)}</p>
      )}
      {(extras.length > 0 || rows.length > 3) && (
        <button
          aria-expanded={all}
          onClick={() => {
            if (all && !rows.slice(0, 3).some((x) => selected(x.move))) mark()
            toggle(!all)
          }}
        >
          {t(all ? 'close' : 'all', moves.length)}
        </button>
      )}
      {d?.score !== undefined && <p className="minor">{t('estimateNote')}</p>}
      {pv && pv.length > 1 && (
        <details open>
          <summary>{t('line')}</summary>
          <div className="trail">
            {pv.map((m, i) => (
              <button key={i} title={t('applyVariation', i + 1)} onClick={() => line(pv, i + 1)}>
                {i + 1}. {notation(m)}
              </button>
            ))}
          </div>
          <p className="minor">{t('predicted')}</p>
        </details>
      )}
    </section>
  )
}
function Timeline({ reports, h, go }: { reports: Report[]; h: History; go: (i: number) => void }) {
  const t = useText()
  if (!reports.length) return null
  const rows = reports.map(({ d, index }) => {
    const played = h.entries[index + 1]?.move
    const mark = index < h.index && played ? compare(d, played, h.entries[index].state.turn) : undefined
    return { d, index, mark }
  })
  const turns = rows.filter((x) => x.mark?.change || x.mark?.key === 'changeDistance')
  // Only compare alternatives within a single root, never pool scores across searches.
  function item({ d, index, mark }: (typeof rows)[number]) {
    return (
      <button
        key={index}
        onClick={() => {
          go(index)
          window.scrollTo(0, 0)
        }}
      >
        <b>{index === h.index ? t('end') : index + 1 + '.'}</b>
        <div>
          {t(evaluation(d))}
          {d.score !== undefined ? ' · ' + score(d.score) : ''}
          {mark && <p className="minor">{t(mark.key, mark.n ?? 0)}</p>}
        </div>
      </button>
    )
  }
  return (
    <div className="timeline">
      <ReviewPlot reports={reports} total={h.index} />
      {!!turns.length && (
        <details open>
          <summary>{t('decisions')}</summary>
          <div>{turns.map(item)}</div>
        </details>
      )}
      <details open>
        <summary>{t('timeline')}</summary>
        <div>{rows.map(item)}</div>
      </details>
    </div>
  )
}
