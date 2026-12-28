import { lazy, Suspense, Component, useEffect, useState, useMemo, type ReactNode } from 'react'
import { type GameState } from '../src/engine/index.ts'
import { type PlayVariant as Variant } from '../src/engine/repetition.ts'
import { Badge, Icon } from '../src/ui/Art.tsx'
import { Landscape } from '../src/ui/Landscape.tsx'
import { Text, translator, type Word } from './language.ts'
import {
  archiveGame,
  key,
  fresh,
  persist,
  restore,
  outcome,
  shared,
  type Match,
  type Config,
} from './session.ts'
import { Glyph, Modal } from './common.tsx'
import { Setup, Settings } from './Setup.tsx'
import { Play } from './Play.tsx'
import { Analysis } from './Analysis.tsx'
import { Learn, Research } from './Guide.tsx'
import { Legal, Storage, notices, remembers, consentKey } from './Legal.tsx'
import { service } from './services.ts'
import { decode, progressKey, empty } from './puzzles/progress.ts'
const Puzzles = lazy(() => import('./puzzles/Puzzles.tsx'))
const Online = lazy(() => import('./online/Online.tsx'))
class Screen extends Component<{ children: ReactNode; error: string }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <main className="layout">
        <section role="alert">{this.props.error}</section>
      </main>
    ) : (
      this.props.children
    )
  }
}
const routes = ['play', 'puzzles', 'analysis', 'learn', 'research'] as const
const meta = {
  play: 'playMeta',
  puzzles: 'puzzles',
  online: 'online',
  analysis: 'analysisMeta',
  learn: 'learnMeta',
  research: 'researchMeta',
  settings: 'settingsMeta',
  privacy: 'privacy',
  legalNotice: 'legalNotice',
  credits: 'credits',
} as const
type Page = keyof typeof meta
function route() {
  const k = location.hash.slice(1).split('?')[0]
  return Object.hasOwn(meta, k) ? (k as Page) : 'play'
}
type Dialog = { name: Word; body: ReactNode }
export function App() {
  const [saving, allow] = useState(remembers)
  const [boot] = useState(() => (saving ? restore() : restore(() => null))),
    [game, change] = useState(boot.game),
    [prefs, set] = useState(boot.prefs),
    [archive, update] = useState(boot.archive)
  const [error, warn] = useState<Word | undefined>(boot.error ? 'localError' : undefined)
  const [progress, setProgress] = useState(() => {
    try {
      return saving ? decode(localStorage.getItem(progressKey), 384) : empty()
    } catch {
      return empty()
    }
  })
  useEffect(() => {
    if (saving && remembers())
      try {
        localStorage.setItem(progressKey, JSON.stringify(progress))
      } catch {
        warn('saveError')
      }
  }, [progress, saving])
  const [modal, show] = useState<Dialog>(),
    [page, go] = useState(route),
    [session, reset] = useState(0)
  const [review, setReview] = useState<{ game: Match; index: number; invalid?: boolean }>()
  const t = useMemo(() => translator(prefs.lang), [prefs.lang])
  const close = () => show(undefined)
  useEffect(() => {
    const nav = () => {
      if (location.hash.startsWith('#analysis?')) {
        try {
          const x = shared(location.hash)
          setReview({ game: fresh({ ...prefs.defaults, variant: x.variant }, x.state), index: 0 })
        } catch {
          setReview({ game: fresh(prefs.defaults), index: 0, invalid: true })
        }
      }
      close()
      go(route())
      reset((i) => i + 1)
      window.scrollTo(0, 0)
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>('main')?.focus({ preventScroll: true }),
      )
    }
    if (location.hash.startsWith('#analysis?')) nav()
    window.addEventListener('hashchange', nav)
    return () => window.removeEventListener('hashchange', nav)
  }, [])
  useEffect(() => {
    document.documentElement.lang = prefs.lang
    document.title = 'Fox & Hen · ' + t(page)
    document.querySelector('meta[name=description]')?.setAttribute('content', t(meta[page]))
  }, [t, page, prefs.lang])
  useEffect(() => {
    if (saving && remembers() && !persist(prefs, game, archive)) warn('saveError')
  }, [game, prefs, archive, saving])
  useEffect(() => {
    function sync(event: StorageEvent) {
      if ((!event.key || event.key === consentKey) && !remembers()) allow(false)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  const commit = (next: Match) => {
    change(next)
    if (outcome(next)) update((a) => archiveGame(a, next))
  }
  const confirm = (name: Word, message: Word, fn: () => void, ok: Word = name) =>
    show({
      name,
      body: (
        <div className="stack">
          <p>{t(message)}</p>
          <div className="actions">
            <button onClick={close}>{t('cancel')}</button>
            <button
              className="primary"
              onClick={() => {
                close()
                fn()
              }}
            >
              {t(ok)}
            </button>
          </div>
        </div>
      ),
    })
  const storeChoice = (on: boolean) => {
    function save(load = false) {
      try {
        if (load) {
          const previous = restore()
          if (previous.error) {
            warn('localError')
            return
          }
          change(previous.game)
          set(previous.prefs)
          update(previous.archive)
          setReview(undefined)
        }
        localStorage.setItem(consentKey, 'yes')
        allow(true)
      } catch {
        warn('storageError')
      }
    }
    if (!on)
      return confirm(
        saving ? 'optOut' : 'eraseOld',
        'eraseNote',
        () => {
          try {
            localStorage.removeItem(consentKey)
            allow(false)
            localStorage.removeItem(key)
            localStorage.removeItem(progressKey)
          } catch {
            warn('storageError')
          }
        },
        'delete',
      )
    try {
      if (localStorage.getItem(key) !== null) confirm('older', 'olderNote', () => save(true), 'resume')
      else save()
    } catch {
      warn('storageError')
    }
  }
  const storage = <Storage active={saving} change={storeChoice} />
  const start = (next: Match, remember = true) => {
    const swap = () => {
      if (game.history.index || outcome(game)) update((a) => archiveGame(a, game))
      if (remember) set({ ...prefs, defaults: next.config })
      if (!outcome(next)) update((a) => a.filter((g) => g.date !== next.date))
      commit(next)
      close()
      setReview(undefined)
      reset((i) => i + 1)
      location.hash = 'play'
      window.scrollTo(0, 0)
    }
    if (!outcome(game) && game.history.index && game.date !== next.date)
      confirm('replace', 'replaceNote', swap, 'start')
    else swap()
  }
  const setup = (state?: GameState, variant?: Variant, config: Config = prefs.defaults) =>
    show({
      name: state ? 'fromHere' : 'newGame',
      body: (
        <Setup
          fixed={!!state}
          defaults={{ ...config, variant: variant ?? config.variant }}
          start={(c) => start(fresh(c, state))}
        />
      ),
    })
  const analyze = (g: Match, index: number) => {
    setReview({ game: g, index })
    close()
    location.hash = 'analysis'
    reset((i) => i + 1)
  }
  function recent() {
    const list = archive
    show({
      name: 'recent',
      body: (
        <div className="stack">
          {!list.length && <p>{t('noRecent')}</p>}
          {list.map((g) => {
            const end = outcome(g)
            return (
              <div key={g.date} className="archive">
                <div>
                  <strong>
                    {t(
                      end
                        ? end.winner === 'hens'
                          ? 'henWin'
                          : end.winner === 'foxes'
                            ? 'foxWin'
                            : 'draw'
                        : 'savedGame',
                    )}
                  </strong>
                  <p>
                    {new Date(g.date).toLocaleString(prefs.lang)} · {t('turns', g.history.index)}
                  </p>
                </div>
                <div className="actions">
                  {!end && <button onClick={() => start(g, false)}>{t('resume')}</button>}
                  <button onClick={() => analyze(g, g.history.index)}>{t('review')}</button>
                  <button
                    aria-label={t('delete')}
                    onClick={() => {
                      update(list.filter((x) => x.date !== g.date))
                      close()
                    }}
                  >
                    <Glyph name="trash" />
                  </button>
                </div>
              </div>
            )
          })}
          {!!list.length && (
            <button onClick={() => confirm('clearHistory', 'clearConfirm', () => update([]))}>
              {t('clearHistory')}
            </button>
          )}
        </div>
      ),
    })
  }
  const current = review ?? { game, index: game.history.index }
  return (
    <Text.Provider value={t}>
      <Landscape />
      <a
        className="skip"
        href="#content"
        onClick={(e) => {
          e.preventDefault()
          document.querySelector<HTMLElement>('main')?.focus()
        }}
      >
        {t('skip')}
      </a>
      <header>
        <div className="top">
          <a className="brand" href="#play">
            <Badge side="foxes" size={44} />
            <span>
              Fox <em>&amp;</em> Hen
            </span>
          </a>
          <nav aria-label={t('main')}>
            {routes.map((r, i) => (
              <a
                key={r}
                href={'#' + r}
                aria-current={page === r || (page === 'online' && r === 'play') ? 'page' : undefined}
                onClick={() => {
                  if (r === 'analysis' && page !== 'analysis') setReview(undefined)
                }}
              >
                {r === 'puzzles' ? (
                  <Glyph name="bulb" />
                ) : r === 'research' ? (
                  <Glyph name="research" />
                ) : (
                  <Icon name={(['board', 'board', 'analysis', 'book'] as const)[i]} />
                )}
                {t(r)}
              </a>
            ))}
          </nav>
          <div className="utilities">
            <button
              title={t('language')}
              aria-label={t('language')}
              onClick={() => set({ ...prefs, lang: prefs.lang === 'en' ? 'de' : 'en' })}
            >
              <Glyph name="globe" size={17} />
              {prefs.lang.toUpperCase()}
            </button>
            <a
              aria-label={t('settings')}
              title={t('settings')}
              className="square"
              href="#settings"
              aria-current={page === 'settings' ? 'page' : undefined}
            >
              <Icon name="settings" size={21} />
            </a>
          </div>
        </div>
      </header>
      {!!error && (
        <div className="notice" role="alert">
          {t(error)}
          <button className="square" onClick={() => warn(undefined)} aria-label={t('close')}>
            <Icon name="close" />
          </button>
        </div>
      )}
      {page === 'play' ? (
        <Play
          key={session}
          prefs={prefs}
          game={game}
          change={commit}
          paused={!!modal}
          setup={() => setup()}
          recent={recent}
          analyze={(i) => analyze(game, i)}
          show={(name, body) => show({ name, body })}
          close={close}
          confirm={confirm}
          start={start}
        />
      ) : page === 'puzzles' || page === 'online' ? (
        <Screen key={session} error={t(page === 'puzzles' ? 'puzzleMissing' : 'roomUnavailable')}>
          <Suspense
            fallback={
              <main className="layout">
                <section role="status">{t('loading')}</section>
              </main>
            }
          >
            {page === 'puzzles' ? (
              <Puzzles prefs={prefs} progress={progress} update={setProgress} saving={saving} />
            ) : (
              <Online prefs={prefs} analyze={analyze} />
            )}
          </Suspense>
        </Screen>
      ) : page === 'analysis' ? (
        <Analysis
          key={session}
          prefs={prefs}
          source={current.game}
          index={current.index}
          invalid={current.invalid}
          setup={setup}
          paused={!!modal}
        />
      ) : page === 'learn' ? (
        <Learn
          prefs={prefs}
          progress={(lesson) => set({ ...prefs, lesson })}
          start={() =>
            setup(undefined, undefined, {
              ...prefs.defaults,
              mode: 'computer',
              side: 'hens',
              level: 'beginner',
              engine: 'auto',
              variant: 'R',
              book: false,
            })
          }
        />
      ) : page === 'research' ? (
        <Research lang={prefs.lang} />
      ) : page === 'settings' ? (
        <Settings prefs={prefs} set={set} storage={storage} />
      ) : (
        <Legal page={page} storage={storage} lang={prefs.lang} />
      )}
      <footer className="disclosures">
        {service.github && (
          <a href="https://github.com/Pockenauer-AI/fox-and-hen" rel="noreferrer">
            GitHub
          </a>
        )}
        {notices.map((k) => (
          <a key={k} href={'#' + k} aria-current={page === k ? 'page' : undefined}>
            {t(k)}
          </a>
        ))}
      </footer>
      {modal && (
        <Modal title={t(modal.name)} close={close}>
          {modal.body}
        </Modal>
      )}
    </Text.Provider>
  )
}
