import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Badge, Icon } from '../src/ui/Art.tsx'
import { label, Board, pieceAt, type Motion } from '../src/ui/Board.tsx'
import type { History } from '../src/ui/history.ts'
import {
  nodes,
  inspect,
  count,
  house,
  applyMove,
  positionKey,
  type Position,
  type Side,
  type Move,
  type GameState,
} from '../src/engine/index.ts'
import { playRules as rules, type PlayVariant as Variant } from '../src/engine/repetition.ts'
import { useText, type Word } from './language.ts'
import { pack, type Match, type Preferences } from './session.ts'

const paths = {
  down: 'm6 9 6 6 6-6',
  bulb: 'M9 18h6M10 21h4M8 15c0-2-3-3-3-7a7 7 0 0 1 14 0c0 4-3 5-3 7ZM10 8l2 2 2-2m-2 2v5',
  plus: 'M12 5v14M5 12h14',
  more: 'M5 12h.2M12 12h.2M19 12h.2',
  previous: 'm15 6-6 6 6 6',
  next: 'm9 6 6 6-6 6',
  first: 'm17 6-6 6 6 6M6 6v12',
  end: 'm7 6 6 6-6 6M18 6v12',
  arrow: 'M3 12h17m-6-6 6 6-6 6',
  flag: 'M5 21V4q4-3 8 0t7 0v10q-3 3-7 0t-8 0',
  research: 'M9 3h6M10 4v6L4 20a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1L14 10V4M8 14q3-2 5 0t4 0',
  share: 'M12 15V3m-5 5 5-5 5 5M5 13v7h14v-7',
  check: 'm4 12 5 5L20 6',
  trash: 'M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15M10 10v7m4-7v7',
  shuffle: 'M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-3-3 3 3-3 3',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20',
  edit: 'M3 21l2-6L17 3l4 4L9 19ZM14 6l4 4',
  swap: 'M3 7h17m-5-5 5 5-5 5m6 5H4m5 5-5-5 5-5',
  stop: 'M5 5H19V19H5Z',
}
export function Glyph({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={name === 'more' ? 4 : 1.9}
    >
      <path d={paths[name]} />
    </svg>
  )
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null),
    t = useText()
  useLayoutEffect(() => {
    const d = ref.current!
    const opener = document.activeElement
    d.showModal()
    return () => {
      d.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="modalHeading"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialog-body">
        <h2 id="modalHeading">
          {title}
          <button className="square" onClick={close} aria-label={t('close')}>
            <Icon name="close" />
          </button>
        </h2>
        {children}
      </div>
    </dialog>
  )
}
export const notation = (m: Move) =>
  [m.from, ...m.path].map(label).join(m.captures.length ? ' × ' : ' → ')
export const route = (m: Move) => [m.from, ...m.path]
export type SurfaceProps = {
  state: GameState
  variant: Variant
  prefs: Preferences
  onMove?: (m: Move) => void
  edit?: (id: number) => void
  draft?: Position
  onMiss?: (id: number) => void
  last?: Move
  guide?: number[]
  variation?: boolean
  player?: Side
  onSelection?: (depth: number, partial?: Position, chosen?: boolean) => void
  clear?: number
  ids?: boolean
}
export function Surface({
  state,
  variant,
  prefs,
  onMove,
  edit,
  draft,
  onMiss,
  last,
  guide,
  variation,
  player,
  onSelection,
  clear,
  ids,
}: SurfaceProps) {
  const t = useText()
  const moves = inspect(state, rules(variant)).moves
  const [selection, set] = useState<number[]>([])
  const [jump, setJump] = useState<Motion>()
  const [frame, setFrame] = useState(Infinity),
    completed = useRef(false)
  const animate = prefs.animation && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const manual = selection.length > 1,
    from = selection[0],
    depth = selection.length - 1
  const choices = moves.filter(
    (m) => m.from === from && selection.slice(1).every((x, i) => m.path[i] === x),
  )
  const targets = onMove ? choices.map((m) => m.path[depth]) : []
  const sources = onMove && !manual ? moves.map((m) => m.from) : []
  const forced = moves.length > 0 && moves.every((m) => m.captures.length > 0)
  const [prev, setPrev] = useState<GameState>()
  useLayoutEffect(() => {
    // Only animate an actual transition. Browsing, clearing a hint and restoring a saved
    // game must never replay a capture over a different position.
    let next = Infinity
    if (prev && prev !== state && last && animate && onSelection) {
      try {
        if (positionKey(applyMove(prev, last, rules(variant))) === positionKey(state))
          next = completed.current ? last.path.length - 1 : 0
      } catch {
        /* non-adjacent history navigation */
      }
    }
    completed.current = false
    set([])
    setJump(undefined)
    setFrame(next)
    setPrev(state)
  }, [state, clear])
  const valid = prev === state
  const motion =
    animate && valid && !draft
      ? (jump ??
        (last && onSelection && frame < last.path.length
          ? {
              from: frame ? last.path[frame - 1] : last.from,
              to: last.path[frame],
              side: state.turn === 'hens' ? ('foxes' as const) : ('hens' as const),
              victim: last.captures[frame],
              token: frame,
            }
          : undefined))
      : undefined
  useEffect(() => {
    if (!motion || jump || !last) return
    const timer = setTimeout(() => setFrame((x) => x + 1), 195)
    return () => clearTimeout(timer)
  }, [frame, valid, last, animate, jump])
  const position = (): Position => {
    if (draft) return draft
    if (valid && manual && choices[0])
      return {
        ...state,
        foxes: (state.foxes & ~nodes[from].bit) | nodes[selection.at(-1)!].bit,
        hens: choices[0].captures.slice(0, depth).reduce((v, i) => v & ~nodes[i].bit, state.hens),
      }
    if (motion && last && last.path.length > frame + 1 && !jump)
      return {
        ...state,
        foxes: (state.foxes & ~nodes[last.path.at(-1)!].bit) | nodes[motion.to].bit,
        hens: last.captures.slice(frame + 1).reduce((v, i) => v | nodes[i].bit, state.hens),
      }
    return state
  }
  const displayed = position()
  function pick(id: number) {
    if (edit) return edit(id)
    if (!onMove || !valid) return
    if (targets.includes(id)) {
      const move = choices.find((m) => m.path[depth] === id)!
      if (move.path.length === depth + 1) {
        completed.current = manual
        set([])
        setJump(undefined)
        onSelection?.(0)
        onMove(move)
      } else {
        setJump({
          from: selection.at(-1)!,
          to: id,
          side: state.turn,
          token: depth + 1,
          victim: move.captures[depth],
        })
        set([...selection, id])
        onSelection?.(
          depth + 1,
          {
            ...state,
            hens: move.captures
              .slice(0, depth + 1)
              .reduce((bits, i) => bits & ~nodes[i].bit, state.hens),
            foxes: (state.foxes & ~nodes[from].bit) | nodes[id].bit,
          },
          true,
        )
      }
    } else if (!manual && sources.includes(id)) {
      setFrame(Infinity)
      set(from === id ? [] : [id])
      onSelection?.(0, undefined, from !== id)
    } else onMiss?.(id)
  }
  const flip = prefs.orientation === 'bottom' || (prefs.orientation === 'player' && player === 'foxes')
  return (
    <Board
      position={displayed}
      flip={flip}
      motion={motion}
      labels={!!ids}
      coordinates={prefs.coordinates && !ids}
      editing={!!edit}
      selected={valid ? selection.at(-1) : undefined}
      targets={valid ? targets : []}
      sources={sources}
      showLegal={prefs.legal || forced}
      forced={forced}
      guide={guide}
      variation={variation}
      onPick={pick}
      onMiss={onMiss}
      last={manual ? selection : last && prefs.last && !draft ? route(last) : undefined}
      victims={
        manual
          ? choices[0]?.captures.slice(0, depth)
          : last && prefs.last && !draft
            ? last.captures
            : undefined
      }
      boardName={t('board')}
      description={(i) => {
        const v = pieceAt(displayed, i)
        return [
          label(i),
          t(v === 'hens' ? 'hen' : v === 'foxes' ? 'fox' : 'empty'),
          targets.includes(i)
            ? t('destination')
            : selection.at(-1) === i
              ? t('chosen')
              : sources.includes(i)
                ? t(forced ? 'must' : 'available')
                : '',
          guide?.includes(i) ? t('tip') : '',
        ]
          .filter(Boolean)
          .join(', ')
      }}
    />
  )
}
export function Stats({ state, captured }: { state: Position; captured: number }) {
  const t = useText()
  return (
    <div className="stats">
      <div>
        <strong>
          <Badge side="hens" size={23} />
          {count(state.hens)}
        </strong>
        {t('remaining')}
      </div>
      <div>
        <strong>
          <Icon name="feather" size={20} />
          {captured}
        </strong>
        {t('captured')}
      </div>
      <div>
        <strong>
          <Icon name="barn" size={21} />
          {count(state.hens & house)}
          <small>/9</small>
        </strong>
        {t('house')}
      </div>
    </div>
  )
}
export function Pager({ go, index, total }: { go: (i: number) => void; index: number; total: number }) {
  const t = useText()
  return (
    <div className="pager">
      {(['first', 'prev', 'next', 'end'] as const).map((w, j) => (
        <button
          key={w}
          aria-label={t(w)}
          title={t(w)}
          disabled={j < 2 ? !index : index === total}
          onClick={() => go([0, index - 1, index + 1, total][j])}
        >
          <Glyph name={w === 'prev' ? 'previous' : w} />
        </button>
      ))}
    </div>
  )
}
export function HistoryPanel({
  history,
  index,
  go,
  analysis,
  review,
  share,
}: {
  history: History
  index: number
  go: (i: number) => void
  analysis?: boolean
  review?: () => void
  share?: () => void
}) {
  // Study the decision before the recorded move. In Play, preview its resulting board.
  const activeRow = analysis ? index : index - 1
  const t = useText(),
    list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const panel = list.current
    if (!panel) return
    const active = panel.querySelector<HTMLElement>('.current')
    if (!active) panel.scrollTop = analysis ? panel.scrollHeight : 0
    else if (active.offsetTop < panel.scrollTop) panel.scrollTop = active.offsetTop
    else if (active.offsetTop + active.offsetHeight > panel.scrollTop + panel.clientHeight)
      panel.scrollTop = active.offsetTop + active.offsetHeight - panel.clientHeight
  }, [index, analysis])
  const total = history.index
  return (
    <section className="history">
      <h2>
        {t('lastMoves')}
        <span className="actions">
          {review && (
            <button className="square" title={t('review')} aria-label={t('review')} onClick={review}>
              <Icon name="analysis" />
            </button>
          )}
          {share && (
            <button
              className="square"
              title={t('shareGame')}
              aria-label={t('shareGame')}
              onClick={share}
            >
              <Glyph name="share" />
            </button>
          )}
        </span>
      </h2>
      {total === 0 ? (
        <div className="empty">
          <svg
            aria-hidden
            width="73"
            height="36"
            viewBox="0 0 73 36"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            <path strokeDasharray="3 5" d="M12 23C24 -13 44 49 57 13" />
            <circle cx="10" cy="27" r="4" />
            <path d="M49 13L59 7L63 18" />
          </svg>
          {t('noMoves')}
          {!analysis && <a href="#learn">{t('overview')}</a>}
        </div>
      ) : (
        <>
          <div className="records" ref={list}>
            {history.entries.slice(1, total + 1).map(({ move }, i) => (
              <button
                key={i}
                aria-current={activeRow === i ? 'step' : undefined}
                className={activeRow === i ? 'current' : ''}
                onClick={() => go(analysis ? i : i + 1)}
              >
                <small>{i + 1}.</small>
                <Badge side={history.entries[i].state.turn} size={22} />
                <span className="sr">{t(history.entries[i].state.turn)}</span>
                <span className="pathText">{notation(move!)}</span>
                {!!move!.captures.length && <small>×{move!.captures.length}</small>}
              </button>
            ))}
          </div>
          <Pager go={go} index={index} total={total} />
        </>
      )}
    </section>
  )
}
export function Copy({ value, game }: { value: string; game?: boolean }) {
  const t = useText(),
    [msg, set] = useState<Word>()
  useEffect(() => set(undefined), [value])
  return (
    <>
      <div className="actions">
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value)
              set('copied')
            } catch {
              set('copyError')
            }
          }}
        >
          <Icon name="copy" />
          {t('copy')}
        </button>
        {game && (
          <button
            onClick={() => {
              const a = document.createElement('a')
              a.href = URL.createObjectURL(new Blob([value], { type: 'application/json' }))
              a.download = 'fox-hen.json'
              a.click()
              setTimeout(() => URL.revokeObjectURL(a.href), 1000)
            }}
          >
            {t('download')}
          </button>
        )}
      </div>
      {msg && <p role="status">{t(msg)}</p>}
    </>
  )
}
export function ExportGame({ game }: { game: Match }) {
  const value = JSON.stringify(pack(game)),
    t = useText()
  return (
    <div className="stack">
      <textarea readOnly aria-label={t('shareGame')} value={value} onFocus={(e) => e.target.select()} />
      <Copy value={value} game />
    </div>
  )
}
export function Select<T extends string>({
  name,
  options,
  value,
  set,
  disabled,
}: {
  name: Word
  options: readonly T[]
  value: T
  set: (x: T) => void
  disabled?: boolean
}) {
  const t = useText()
  return (
    <label className="setting">
      <span>{t(name)}</span>
      <select value={value} disabled={disabled} onChange={(e) => set(e.target.value as T)}>
        {options.map((x) => (
          <option key={x} value={x}>
            {t(x as Word)}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Toggle({
  name,
  value,
  set,
  disabled,
}: {
  name: Word
  value: boolean
  set: (b: boolean) => void
  disabled?: boolean
}) {
  const t = useText()
  return (
    <label className="setting">
      <span>{t(name)}</span>
      <input
        type="checkbox"
        role="switch"
        checked={value}
        disabled={disabled}
        onChange={(e) => set(e.target.checked)}
      />
    </label>
  )
}
