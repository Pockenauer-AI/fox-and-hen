import { useState } from 'react'
import { Badge, Icon } from '../src/ui/Art.tsx'
import { useText } from './language.ts'
import { engines, levels, styles, variants, type Config, type Preferences } from './session.ts'
import { Glyph, Select, Toggle } from './common.tsx'
function PlayingStyle({ c, set }: { c: Config; set: (c: Config) => void }) {
  const t = useText()
  return (
    <fieldset className="playingStyle">
      <legend>{t('playingStyle')}</legend>
      <div className="choice">
        {styles.map((style) => (
          <button key={style} aria-pressed={c.style === style} onClick={() => set({ ...c, style })}>
            {t(style)}
          </button>
        ))}
      </div>
      <p aria-live="polite">{t(c.style === 'optimal' ? 'optimalHelp' : 'aggressiveHelp')}</p>
    </fieldset>
  )
}

function Levels({ c, set }: { c: Config; set: (c: Config) => void }) {
  const t = useText()
  return (
    <fieldset>
      <legend>{t('level')}</legend>
      <div className="choice levels">
        {levels.map((level, i) => (
          <button key={level} aria-pressed={c.level === level} onClick={() => set({ ...c, level })}>
            <span className="strength" aria-hidden>
              {levels.map((k, j) => (
                <i key={k} className={j <= i ? 'lit' : ''} style={{ height: 4 + j * 2 }} />
              ))}
            </span>
            {t(level)}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export function Difficulty({ config, apply }: { config: Config; apply: (c: Config) => void }) {
  const [draft, set] = useState(config),
    t = useText()
  return (
    <div className="setup stack">
      <p>{t('currentOnly')}</p>
      <Levels c={draft} set={set} />
      <PlayingStyle c={draft} set={set} />
      <p>{t('levelHelp')}</p>
      <button
        className="primary big"
        disabled={draft.level === config.level && draft.style === config.style}
        onClick={() => apply(draft)}
      >
        {t('useLevel')}
      </button>
    </div>
  )
}

export function Options({ config: c, update }: { config: Config; update: (x: Config) => void }) {
  const t = useText(),
    weak = levels.indexOf(c.level) < 2
  return (
    <>
      <Select
        name="variant"
        value={c.variant}
        options={variants}
        set={(variant) => update({ ...c, variant, book: false, engine: 'auto' })}
      />
      {c.mode === 'computer' && (
        <>
          <Select
            name="engine"
            options={c.variant === 'D' || c.variant === 'R' ? engines : engines.slice(0, 3)}
            value={c.engine}
            set={(engine) => update({ ...c, engine })}
            disabled={weak}
          />
          <p>
            {t('engineNote')} {t('levelHelp')}
          </p>
          {(c.variant === 'D' || c.variant === 'R') && levels.indexOf(c.level) >= 3 && (
            <>
              <Toggle name="book" value={c.book} set={(book) => update({ ...c, book })} />
              <p>{t('bookNote')}</p>
            </>
          )}
        </>
      )}
    </>
  )
}
export function Setup({
  defaults,
  start,
  fixed,
}: {
  defaults: Config
  start: (c: Config) => void
  fixed?: boolean
}) {
  const [c, set] = useState(defaults),
    t = useText()
  return (
    <div className="setup stack">
      <fieldset>
        <legend>{t('mode')}</legend>
        <div className="choice">
          {(['computer', 'local'] as const).map((mode) => (
            <button key={mode} aria-pressed={c.mode === mode} onClick={() => set({ ...c, mode })}>
              <Icon name={mode === 'computer' ? 'bot' : 'person'} />
              {t(mode)}
            </button>
          ))}
        </div>
        {!fixed && (
          <button
            className="onlineLink"
            onClick={() => {
              location.hash = 'online'
            }}
          >
            <Icon name="person" />
            {t('online')}
          </button>
        )}
      </fieldset>
      {c.mode === 'computer' ? (
        <>
          <fieldset>
            <legend>{t('side')}</legend>
            <div className="choice teams">
              {(['hens', 'foxes', 'random'] as const).map((side) => (
                <button
                  key={side}
                  aria-pressed={c.side === side}
                  onClick={() => set({ ...c, side })}
                >
                  {side === 'random' ? (
                    <Glyph name="shuffle" size={29} />
                  ) : (
                    <Badge side={side} size={34} />
                  )}
                  {t(side)}
                </button>
              ))}
            </div>
          </fieldset>
          <Levels c={c} set={set} />
          <PlayingStyle c={c} set={set} />
        </>
      ) : (
        <p>{t('localNote')}</p>
      )}
      <details>
        <summary>{t('advanced')}</summary>
        <Options config={c} update={set} />
      </details>
      <button className="primary big" onClick={() => start(c)}>
        <Icon name="play" />
        {t(fixed ? 'fromHere' : 'start')}
      </button>
    </div>
  )
}
export function Settings({
  prefs: p,
  set,
  storage,
}: {
  storage: import('react').ReactNode
  prefs: Preferences
  set: (x: Preferences) => void
}) {
  const t = useText()
  return (
    <main className="settings paper" tabIndex={-1}>
      <h1>{t('settings')}</h1>
      <section>
        <label className="setting">
          {t('language')}
          <select
            value={p.lang}
            onChange={(e) => set({ ...p, lang: e.target.value === 'de' ? 'de' : 'en' })}
          >
            <option value="en">English</option>
            <option value="de">Deutsch</option>
          </select>
        </label>
        <h2>{t('display')}</h2>
        <Select
          name="orientation"
          options={['top', 'bottom', 'player'] as const}
          value={p.orientation}
          set={(orientation) => set({ ...p, orientation })}
        />
        {(
          [
            'coordinates',
            'analysisCoordinates',
            'last',
            'legal',
            'sound',
            'animation',
            'confirm',
          ] as const
        ).map((k) => (
          <Toggle key={k} name={k} value={p[k]} set={(v) => set({ ...p, [k]: v })} />
        ))}
        <p>{t('reduced')}</p>
      </section>
      <section>
        <h2>{t('defaults')}</h2>
        <Select
          name="level"
          options={levels}
          value={p.defaults.level}
          set={(level) => set({ ...p, defaults: { ...p.defaults, level } })}
        />
        <PlayingStyle c={p.defaults} set={(defaults) => set({ ...p, defaults })} />
        <details>
          <summary>{t('advanced')}</summary>
          <Options config={p.defaults} update={(defaults) => set({ ...p, defaults })} />
        </details>
      </section>
      {storage}
      <a className="button primary" href="#play">
        {t('back')}
      </a>
    </main>
  )
}
