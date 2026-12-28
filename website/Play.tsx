import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  count,
  inspect,
  createInitialState,
  positionKey,
  type Side,
  type Move,
  type Position,
} from '../src/engine/index.ts'
import { playRules as rules } from '../src/engine/repetition.ts'
import { Icon, Badge } from '../src/ui/Art.tsx'
import { label } from '../src/ui/Board.tsx'
import { useText, type Word } from './language.ts'
import {
  auto,
  play,
  step,
  restart,
  resign,
  outcome,
  recent,
  other,
  fresh,
  type Match,
  type Preferences,
} from './session.ts'
import { HistoryPanel, Stats, Surface, route, notation, ExportGame, Glyph } from './common.tsx'
import { Result, reason } from './Result.tsx'
import { Difficulty } from './Setup.tsx'
import { useMachine } from './useMachine.ts'
import { explanation } from './explain.ts'
import type { Decision } from './protocol.ts'
let sound: AudioContext | undefined
function tap(prepare = false) {
  try {
    const ctx = (sound ??= new AudioContext())
    if (ctx.state === 'suspended') void ctx.resume()
    if (prepare) return
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.065), ctx.sampleRate)
    const data = b.getChannelData(0)
    for (let i = 0; i < data.length; i++)
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.009)) * 0.18
    const s = ctx.createBufferSource(),
      f = ctx.createBiquadFilter()
    f.frequency.value = 1050
    s.buffer = b
    s.connect(f).connect(ctx.destination)
    s.start()
  } catch {
    /* Audio is optional. */
  }
}
type Props = {
  game: Match
  prefs: Preferences
  change: (g: Match) => void
  start: (g: Match) => void
  paused: boolean
  setup: () => void
  recent: () => void
  analyze: (i: number) => void
  show: (name: Word, body: ReactNode) => void
  close: () => void
  confirm: (name: Word, message: Word, fn: () => void) => void
}
export function Play({
  game: g,
  prefs,
  change,
  start,
  paused,
  setup,
  recent: past,
  analyze,
  show,
  close,
  confirm,
}: Props) {
  const t = useText(),
    [view, see] = useState<number>(),
    [prefix, setPrefix] = useState(0),
    [clear, reset] = useState(0)
  const [partial, previewJump] = useState<Position>(),
    [chosen, choose] = useState(false)
  const [retry, again] = useState(0),
    [stage, setStage] = useState(0),
    [halt, hold] = useState(false),
    [limited, limit] = useState<Word>()
  const { history: h, config: c } = g,
    local = c.mode === 'local',
    i = view ?? h.index,
    entry = h.entries[i],
    s = entry.state,
    last = entry.move,
    end = outcome(g)
  const preview = view !== undefined,
    cpu = auto(g) && !preview
  const { moves } = inspect(s, rules(c.variant)),
    forced = moves.length > 0 && moves.every((m) => m.captures.length)
  const machine = useMachine(),
    hint = stage ? machine.result : undefined
  const side = s.turn,
    captured = count(h.entries[0].state.hens) - count((partial ?? s).hens)
  const human = !cpu && !preview && !end
  function dismiss() {
    machine.stop()
    setStage(0)
    setPrefix(0)
    previewJump(undefined)
    choose(false)
    reset((x) => x + 1)
    hold(false)
  }
  function commit(m: Move) {
    dismiss()
    if (prefs.sound) tap()
    change(play(g, m))
  }
  const navigate = (j: number) => {
    dismiss()
    see(j === h.index ? undefined : j)
  }
  const rewind = (n: -1 | 1) => {
    dismiss()
    see(undefined)
    change(step(g, n))
  }
  useLayoutEffect(() => {
    if (!cpu || paused || halt) return
    const cancel = machine.run(
      {
        kind: 'move',
        state: s,
        variant: c.variant,
        level: c.level,
        engine: c.engine,
        style: c.style,
        book: c.book,
        recent: recent(h),
      },
      (d: Decision) => {
        if (!d.move) return
        limit(
          d.limited
            ? d.source === 'verificationFailed' || d.source === 'networkFailed'
              ? d.source
              : 'limited'
            : undefined,
        )
        commit(d.move)
      },
    )
    return cancel
  }, [g, paused, preview, halt, retry])
  const who = (p: Side) =>
    t(local ? (p === g.human ? 'player1' : 'player2') : p === g.human ? 'you' : 'computer')
  const title = preview
    ? t('reviewPosition')
    : cpu
      ? t(halt ? 'computerPaused' : machine.error ? 'taskError' : 'thinking')
      : prefix
        ? t('continue')
        : forced
          ? t('must')
          : local
            ? t(side === 'hens' ? 'henTurn' : 'foxTurn')
            : t('yourTurn')
  const note = preview
    ? t('past', i, h.index)
    : cpu
      ? t('thinkingNote', t(side), t(c.level))
      : prefix
        ? t('jump')
        : chosen
          ? t('pickTarget')
          : forced
            ? t('mustNote')
            : t(side === 'hens' ? 'pickHen' : 'pickFox')
  const ask = (action: 'restart' | 'resign') => {
    const yes = () => {
      dismiss()
      limit(undefined)
      see(undefined)
      close()
      change(action === 'restart' ? restart(g) : resign(g))
    }
    if (prefs.confirm && (action === 'resign' || h.index || prefix))
      confirm(action, action === 'restart' ? 'restartNote' : 'resignNote', yes)
    else yes()
  }
  function changeLevel() {
    machine.stop()
    setStage(0)
    show(
      'changeLevel',
      <Difficulty
        config={c}
        apply={(config) => {
          limit(undefined)
          change({ ...g, config })
          close()
        }}
      />,
    )
  }
  function more() {
    show(
      'more',
      <div className="menu stack">
        <button onClick={past}>
          <Icon name="history" />
          {t('recent')}
        </button>
        <button onClick={() => analyze(i)}>
          <Icon name="analysis" />
          {t('review')}
        </button>
        <button onClick={() => show('shareGame', <ExportGame game={g} />)}>
          <Glyph name="share" />
          {t('shareGame')}
        </button>
        {human && !prefix && (
          <button
            onClick={() =>
              show(
                'legalMoves',
                <div className="stack">
                  {moves.map((m, j) => (
                    <button
                      key={j}
                      onClick={() => {
                        close()
                        commit(m)
                      }}
                    >
                      {notation(m)}
                    </button>
                  ))}
                </div>,
              )
            }
          >
            <Icon name="route" />
            {t('legalMoves')}
          </button>
        )}
        {!end && !preview && (
          <button className="danger" onClick={() => ask('resign')}>
            <Glyph name="flag" />
            {t('resign')}
          </button>
        )}
      </div>,
    )
  }
  const hintPanel = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (stage && window.matchMedia('(max-width:880px)').matches)
      hintPanel.current?.scrollIntoView({ block: 'nearest' })
  }, [stage, hint?.move])
  const getHint = () => {
    dismiss()
    setStage(1)
    machine.run({
      kind: 'hint',
      state: s,
      variant: c.variant,
      engine: 'auto',
      ms: 700,
      recent: recent(h),
    })
  }
  const replacement = (swap = false) => {
    const chosen = swap ? other(g.human) : g.human
    const next = fresh({ ...c, side: chosen }, h.entries[0].state)
    start(next)
  }
  return (
    <main
      className="layout play"
      tabIndex={-1}
      onPointerDown={() => {
        if (prefs.sound) tap(true)
      }}
    >
      <Result
        key={g.date}
        end={end}
        human={local ? undefined : g.human}
        previouslyFinished={
          h.index < h.entries.length - 1 && !!inspect(h.entries.at(-1)!.state, rules(c.variant)).result
        }
      >
        {(done) => (
          <>
            <button
              className="primary"
              onClick={() => {
                done()
                replacement()
              }}
            >
              <Icon name="restart" />
              {t('again')}
            </button>
            <button
              onClick={() => {
                done()
                replacement(true)
              }}
            >
              <Glyph name="swap" />
              {t('swap')}
            </button>
            <button
              onClick={() => {
                done()
                setup()
              }}
            >
              {t('newGame')}
            </button>
            <button
              onClick={() => {
                done()
                analyze(h.index)
              }}
            >
              <Icon name="analysis" />
              {t('review')}
            </button>
          </>
        )}
      </Result>
      <div className="board-area">
        <Surface
          prefs={prefs}
          player={local ? undefined : g.human}
          state={s}
          variant={c.variant}
          onMove={human ? commit : undefined}
          last={last}
          clear={clear}
          onSelection={(d, part, selected) => {
            setPrefix(d)
            previewJump(part)
            choose(!!selected)
            if (stage) {
              setStage(0)
              machine.stop()
            }
          }}
          guide={hint?.move ? (stage === 1 ? [hint.move.from] : route(hint.move)) : undefined}
        />
        <div className="toolbar">
          {preview ? (
            <>
              <button onClick={() => navigate(i - 1)} disabled={!i}>
                <Glyph name="previous" />
                {t('prev')}
              </button>
              <button className="accent" onClick={() => navigate(h.index)}>
                {t('live')}
              </button>
              <button aria-label={t('next')} onClick={() => navigate(i + 1)}>
                <Glyph name="next" />
              </button>
            </>
          ) : (
            <>
              <button
                title={t('undo')}
                disabled={step(g, -1) === g || !!prefix}
                onClick={() => rewind(-1)}
              >
                <Icon name="undo" />
                {t('undo')}
              </button>
              <button
                title={t('redo')}
                disabled={step(g, 1) === g || !!prefix}
                onClick={() => rewind(1)}
              >
                <Icon name="redo" />
                {t('redo')}
              </button>
              <span />
              <button
                className="tipBtn"
                title={t('hint')}
                disabled={!human || !!prefix}
                aria-expanded={!!stage}
                onClick={() => (stage ? dismiss() : getHint())}
              >
                <Glyph name="bulb" />
                {t('hint')}
              </button>
              <button title={t('restart')} onClick={() => ask('restart')}>
                <Icon name="restart" />
                {t('restart')}
              </button>
            </>
          )}
        </div>
        <span className="sr" role="status">
          {last && t('action', t(other(side)), notation(last))}
          {last?.captures.length ? ' · ' + t('victims', last.captures.map(label).join(', ')) : ''}
        </span>
      </div>
      <aside>
        {end && !preview ? (
          <section className="status result">
            <div className="turn" role="status">
              {end.winner !== 'draw' && <Portrait side={end.winner} />}
              <div>
                <h1>
                  {t(end.winner === 'hens' ? 'henWin' : end.winner === 'foxes' ? 'foxWin' : 'draw')}
                </h1>
                <p>
                  {!local && end.winner !== 'draw' && (
                    <b>{t(end.winner === g.human ? 'won' : 'lost')} · </b>
                  )}
                  {t(h.index === 1 ? 'oneTurn' : 'turns', h.index)}
                </p>
              </div>
            </div>
            <p>{t(reason(end))}</p>
            <Stats state={partial ?? s} captured={captured} />
            <div className="stack result-actions">
              <button className="primary" onClick={() => replacement()}>
                <Icon name="restart" />
                {t('again')}
              </button>
              <button onClick={() => replacement(true)}>
                <Glyph name="swap" />
                {t(local ? 'swapLocal' : 'swap')}
              </button>
              <button onClick={() => analyze(i)}>
                <Icon name="analysis" />
                {t('review')}
              </button>
            </div>
          </section>
        ) : (
          <section className={'status' + (forced && !preview && !cpu ? ' required' : '')}>
            <div className="turn" aria-live="polite">
              <Portrait side={side} />
              <div>
                <h1 className={cpu && machine.busy && !paused && !halt ? 'thinking' : undefined}>
                  {title}
                </h1>
                <p>{note}</p>
              </div>
              <span className="move-count">{t('move', i + 1)}</span>
            </div>
            <Stats state={partial ?? s} captured={captured} />
            {!preview && !prefix && !local && !cpu && last && prefs.last && (
              <p className="recentMove">
                <b>{t('computer')}</b> {notation(last)}
                {last.captures.length ? (
                  <span> · {t('victims', last.captures.map(label).join(', '))}</span>
                ) : null}
              </p>
            )}
            {cpu && (
              <button
                className="link"
                onClick={() => (machine.error ? again((i) => i + 1) : hold(!halt))}
              >
                {t(machine.error ? 'retry' : halt ? 'resume' : 'pause')}
              </button>
            )}
            {limited && <p className="minor">{t(limited)}</p>}
          </section>
        )}
        {!!stage && (
          <section ref={hintPanel} className="hintBox">
            <h2>
              <span>
                <Glyph name="bulb" />
                {t('hint')}
              </span>
              <button aria-label={t('cancel')} className="square" onClick={dismiss}>
                <Icon name="close" />
              </button>
            </h2>
            <div role="status">
              {hint?.move ? (
                <>
                  <strong>
                    {stage === 1
                      ? t('hintPiece', t(side === 'hens' ? 'hen' : 'fox'), label(hint.move.from))
                      : notation(hint.move)}
                  </strong>
                  <p>{t(hint.assurance)}</p>
                  {stage >= 2 && !!hint.move.captures.length && (
                    <p className="victimNote">
                      {t('victims', hint.move.captures.map(label).join(', '))}
                    </p>
                  )}
                  {hint.limited && (
                    <p>
                      {t(
                        hint.source === 'networkFailed' || hint.source === 'verificationFailed'
                          ? hint.source
                          : 'limited',
                      )}
                    </p>
                  )}
                  {stage === 3 && <p>{explanation(t, s, c.variant, hint)}</p>}
                </>
              ) : (
                t(machine.busy ? 'hintWait' : 'noHint')
              )}
            </div>
            {hint?.move && (
              <div className="actions">
                {stage < 3 && (
                  <button onClick={() => setStage(stage + 1)}>
                    {t(stage === 1 ? 'show' : 'explain')}
                  </button>
                )}
                {stage >= 2 && (
                  <button className="primary" onClick={() => commit(hint.move!)}>
                    {t('apply')}
                  </button>
                )}
              </div>
            )}
          </section>
        )}
        <section className="players">
          {!end && (
            <div className="duel">
              {(['hens', 'foxes'] as const).map((p) => (
                <div key={p}>
                  <Badge side={p} size={34} />
                  <div>
                    <b>{who(p)}</b>
                    <small>
                      {t(p)}
                      {!local &&
                        p !== g.human &&
                        (preview ? (
                          ' · ' + t(c.level)
                        ) : (
                          <button
                            className="levelLink"
                            aria-label={t('changeLevel') + ' · ' + t(c.level)}
                            title={t('changeLevel')}
                            aria-haspopup="dialog"
                            onClick={changeLevel}
                          >
                            {t(c.level)}
                            <Glyph name="down" size={14} />
                          </button>
                        ))}
                    </small>
                  </div>
                </div>
              ))}
            </div>
          )}
          {(c.variant !== 'R' ||
            positionKey(h.entries[0].state) !== positionKey(createInitialState())) && (
            <p className="minor">
              {t('custom')} · {t(c.variant)}
            </p>
          )}
          <div className="startRow">
            <button className="primary big" onClick={setup}>
              <Glyph name="plus" size={20} />
              {t('newGame')}
            </button>
            {!i && !preview && !end && (
              <a
                className="button intro"
                aria-label={t('overview')}
                title={t('overview')}
                href="#learn"
              >
                <Icon name="book" />
              </a>
            )}
            <button className="big" aria-label={t('more')} title={t('more')} onClick={more}>
              <Glyph name="more" size={20} />
            </button>
          </div>
        </section>
        <HistoryPanel
          history={h}
          index={i}
          go={navigate}
          review={() => analyze(i)}
          share={() => show('shareGame', <ExportGame game={g} />)}
        />
      </aside>
    </main>
  )
}
function Portrait({ side }: { side: 'hens' | 'foxes' }) {
  return (
    <span className={'portrait ' + side}>
      <Badge side={side} size={44} />
    </span>
  )
}
