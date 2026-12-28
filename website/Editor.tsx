import { useState } from 'react'
import {
  nodes,
  count,
  positionKey,
  createInitialState,
  mirrorBits,
  inspect,
  startPosition,
  type GameState,
  type Position,
} from '../src/engine/index.ts'
import { playRules as rules, type PlayVariant as Variant } from '../src/engine/repetition.ts'
import { Icon } from '../src/ui/Art.tsx'
import { useText, type Word } from './language.ts'
import { Copy, ExportGame, Select, Glyph } from './common.tsx'
import { fresh, importGame, parsePosition, shared, share, variants, type Match } from './session.ts'
const tools = ['relocate', 'addHen', 'addFox', 'remove'] as const
export type Draft = {
  p: Position
  variant: Variant
  tool: (typeof tools)[number]
  from?: number
  error?: Word
}
export function editCell(d: Draft, id: number): Draft {
  const { p, tool, from } = d,
    bit = nodes[id].bit,
    used = (p.hens | p.foxes) & bit
  const drop = { ...d, error: undefined, from: undefined }
  if (tool === 'remove') return { ...drop, p: { ...p, hens: p.hens & ~bit, foxes: p.foxes & ~bit } }
  if (tool === 'relocate' && from === undefined)
    return used ? { ...d, from: id, error: undefined } : { ...d, error: 'choosePiece' }
  if (id === from) return drop
  if (used) return { ...d, error: 'occupied' }
  const old = from === undefined ? 0n : nodes[from].bit
  const side =
    tool === 'relocate' ? (p.hens & old ? 'hens' : 'foxes') : tool === 'addHen' ? 'hens' : 'foxes'
  return { ...drop, p: { ...p, [side]: (p[side] & ~old) | bit } }
}
export function Editor({
  draft: d,
  set,
  apply,
  close,
}: {
  draft: Draft
  set: (x: Draft) => void
  apply: (s: GameState, v: Variant) => void
  close: () => void
}) {
  const t = useText(),
    { p, variant } = d
  const invalid = count(p.foxes) !== 2 ? 'needFoxes' : count(p.hens) > 20 ? 'tooMany' : undefined
  const terminal = !invalid && inspect(startPosition(p,rules(variant)), rules(variant)).result
  const position = (p: Position) => set({ ...d, p, from: undefined, error: undefined })
  return (
    <section className="workshop stack">
      <h2>
        {t('edit')}
        <button className="square" onClick={close} aria-label={t('cancel')}>
          <Icon name="close" />
        </button>
      </h2>
      <p className="minor">{t('setupNote')}</p>
      <div className="choice">
        {tools.map((tool) => (
          <button
            key={tool}
            aria-pressed={tool === d.tool}
            onClick={() => set({ ...d, tool, error: undefined, from: undefined })}
          >
            {t(tool)}
          </button>
        ))}
      </div>
      <div role="status">
        {d.error ? (
          <p className="problem">{t(d.error)}</p>
        ) : (
          d.tool === 'relocate' && <p>{t('choosePiece')}</p>
        )}
      </div>
      <div>
        <Select
          name="turn"
          options={['hens', 'foxes'] as const}
          value={p.turn}
          set={(turn) => position({ ...p, turn })}
        />
        <Select
          name="variant"
          value={variant}
          options={variants}
          set={(variant) => set({ ...d, variant })}
        />
      </div>
      <div className="actions">
        <button onClick={() => position(createInitialState())}>{t('startPos')}</button>
        <button onClick={() => position({ ...p, hens: mirrorBits(p.hens), foxes: mirrorBits(p.foxes) })}>
          {t('mirror')}
        </button>
        <button onClick={() => position({ ...p, hens: 0n, foxes: 0n })}>{t('clear')}</button>
      </div>
      <p role="status">
        {t('hens')} · {count(p.hens)} &nbsp; {t('foxes')} · {count(p.foxes)}
      </p>
      {invalid ? (
        <p role="alert" className="problem">
          {t(invalid)}
        </p>
      ) : (
        terminal && (
          <p>
            {t('terminal')} {t(terminal.reason)}
          </p>
        )
      )}
      <div className="actions">
        <button onClick={close}>{t('cancel')}</button>
        <button
          className="primary"
          disabled={!!invalid}
          onClick={() => apply(startPosition(p, rules(variant)), variant)}
        >
          <Glyph name="check" />
          {t('use')}
        </button>
      </div>
    </section>
  )
}
export function Sharing({
  game,
  state,
  load,
}: {
  game: Match
  state: GameState
  load: (x: Match) => void
}) {
  const t = useText(),
    [input, set] = useState(''),
    [error, warn] = useState(false)
  const link = location.href.split('#')[0] + share(state, game.config.variant)
  const submit = () => {
    try {
      const text = input.trim()
      if (text.startsWith('{')) load(importGame(text))
      else if (text.includes('#analysis?')) {
        const x = shared(text.slice(text.indexOf('#')))
        load(fresh({ ...game.config, variant: x.variant }, x.state))
      } else load(fresh(game.config, parsePosition(text)))
      set('')
      warn(false)
    } catch {
      warn(true)
    }
  }
  return (
    <details>
      <summary>{t('sharing')}</summary>
      <div className="stack">
        {[
          [t('position'), positionKey(state)],
          [t('shareLink'), link],
        ].map(([name, value]) => (
          <div className="stack" key={name}>
            <label>{name}</label>
            <textarea aria-label={name} readOnly onFocus={(e) => e.target.select()} value={value} />
            <Copy value={value} />
          </div>
        ))}
        <details>
          <summary>{t('shareGame')}</summary>
          <ExportGame game={game} />
        </details>
        <label htmlFor="paste">{t('paste')}</label>
        <textarea
          id="paste"
          value={input}
          onChange={(e) => {
            set(e.target.value)
            warn(false)
          }}
        />
        <input
          type="file"
          aria-label={t('importGame')}
          accept=".json,.txt"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (!f) return
            try {
              if (f.size > 350000) throw Error()
              set(await f.text())
              warn(false)
            } catch {
              warn(true)
            }
          }}
        />
        {error && (
          <p role="alert" className="problem">
            {t('invalid')}
          </p>
        )}
        <button disabled={!input.trim()} onClick={submit}>
          {t('load')}
        </button>
      </div>
    </details>
  )
}
