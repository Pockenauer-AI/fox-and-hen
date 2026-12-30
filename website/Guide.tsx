import { useState } from 'react'
import {
  applyMove,
  inspect,
  createInitialState,
  deserializeState,
  type Move,
} from '../src/engine/index.ts'
import { code } from '../src/exact/schema.ts'
import { Badge, Icon } from '../src/ui/Art.tsx'
import { useText, type Word } from './language.ts'
import { share, type Preferences } from './session.ts'
import { Surface, Glyph, notation } from './common.tsx'
import { lessons } from './lessons.ts'
import { coverage } from './tinyCoverage.ts'
import { release } from './release.ts'

type Props = { prefs: Preferences; progress: (x: number) => void; start: () => void }
export function Learn({ prefs, progress, start }: Props) {
  const t = useText(),
    [index, set] = useState(-1),
    [refresh, reset] = useState(0)
  const [done, pass] = useState(false),
    [error, warn] = useState<Word>(),
    [picked, pick] = useState(false),
    [jump, more] = useState(false)
  const lesson = lessons[index],
    illegal = lesson && 'illegal' in lesson
  const move = lesson && inspect(lesson.s).moves.find((m) => code(m) === lesson.answer)
  const state = lesson
    ? done && move
      ? applyMove(lesson.s, move)
      : lesson.s
    : createInitialState()
  function go(i: number) {
    const n = i >= lessons.length ? -1 : i
    reset((x) => x + 1)
    set(n)
    pass(false)
    warn(undefined)
    pick(false)
    more(false)
    if (n >= 0) progress(n)
    window.scrollTo(0, 0)
  }
  function success() {
    pass(true)
    warn(undefined)
    more(false)
    pick(false)
    progress(index + 1)
  }
  function check(m: Move) {
    more(false)
    if (code(m) === lesson.answer) success()
    else {
      warn('otherMove')
      reset((x) => x + 1)
    }
  }
  function blocked(i: number) {
    if (i === 13) {
      pick(true)
      warn(undefined)
    } else if (picked && i === 20 && !inspect(state).moves.some((m) => code(m) === lesson.answer))
      success()
    else warn('miss')
  }
  return (
    <main className="layout learnPage" tabIndex={-1}>
      <div className="board-area">
        <Surface
          prefs={{ ...prefs, coordinates: true, legal: true, orientation: 'top' }}
          state={state}
          variant="D"
          clear={refresh}
          last={done ? move : undefined}
          onMove={lesson && !done && !illegal ? check : undefined}
          guide={illegal && picked ? [13] : undefined}
          edit={illegal && !done ? blocked : undefined}
          onSelection={(n) => {
            more(n > 0)
            warn(undefined)
          }}
          onMiss={lesson && !done && !illegal ? () => warn('miss') : undefined}
        />
        <div className="toolbar">
          {lesson ? (
            <>
              <button onClick={() => go(index)}>
                <Icon name="restart" />
                {t('resetLesson')}
              </button>
              <button onClick={() => go(-1)}>
                <Icon name="book" />
                {t('how')}
              </button>
              {!done && (
                <button onClick={() => go(index + 1)}>
                  {t('skipLesson')}
                  <Glyph name="next" />
                </button>
              )}
            </>
          ) : (
            <button onClick={start}>
              <Icon name="play" />
              {t('firstGame')}
            </button>
          )}
        </div>
      </div>
      <aside>
        {!lesson ? (
          <>
            <section className="status stack">
              <span className="eyebrow">{t('object')}</span>
              <h1>{t('how')}</h1>
              <p>{t('objectText')}</p>
              <button className="primary big" onClick={() => go(prefs.lesson % 8)}>
                <Icon name="book" />
                {t(prefs.lesson > 0 && prefs.lesson < 8 ? 'continueLesson' : 'startLesson')}
                <Glyph name="arrow" />
              </button>
            </section>
            <section className="stack rulesCard">
              <h2>
                <Badge side="hens" size={35} />
                {t('hens')}
              </h2>
              <p>{t('ruleHen')}</p>
              <h2>
                <Badge side="foxes" size={35} />
                {t('foxes')}
              </h2>
              <p>{t('ruleFox')}</p>
              <p>{t('chains')}</p>
              <p>{t('endRule')}</p>
            </section>
          </>
        ) : (
          <>
            <section className="status stack exercise">
              <span className="eyebrow">{t('lesson', index + 1)}</span>
              <progress aria-label={t('lesson', index + 1)} value={index + Number(done)} max={8} />
              <h1>{t(lesson.name)}</h1>
              <p>{t(lesson.task)}</p>
              <div role="status">
                {done ? (
                  <div className="answer">
                    <b className="inline">
                      <Glyph name="check" />
                      {t('good')}
                      {move ? ' · ' + notation(move) : ''}
                    </b>
                    <p>{t(lesson.why)}</p>
                  </div>
                ) : error ? (
                  <p className="problem">{t(jump ? 'jump' : error)}</p>
                ) : jump ? (
                  <b>{t('jump')}</b>
                ) : null}
              </div>
              {done &&
                (index === 7 ? (
                  <>
                    <b>{t('allDone')}</b>
                    <button className="primary" onClick={start}>
                      {t('firstGame')}
                    </button>
                  </>
                ) : (
                  <button className="primary" onClick={() => go(index + 1)}>
                    {t('nextLesson')}
                    <Glyph name="arrow" />
                  </button>
                ))}
            </section>
            <section className="lessons">
              <h2>{t('chooseLesson')}</h2>
              {lessons.map((l, i) => (
                <button
                  key={i}
                  aria-current={index === i ? 'step' : undefined}
                  onClick={() => go(i)}
                >
                  <small>{i + 1}</small>
                  {t(l.name)}
                </button>
              ))}
            </section>
          </>
        )}
        <section className="stack rulesCard">
          <h2>{t('tactics')}</h2>
          <details open={!lesson}>
            <summary>{t('hens')}</summary>
            <p>{t('guideHen')}</p>
          </details>
          <details open={!lesson}>
            <summary>{t('foxes')}</summary>
            <p>{t('guideFox')}</p>
          </details>
          <details>
            <summary>{t('invariant')}</summary>
            <p>{t('topRow')}</p>
          </details>
        </section>
      </aside>
    </main>
  )
}
export function Research({ lang }: { lang: string }) {
  const t = useText(),
    number = new Intl.NumberFormat(lang)
  const metrics = {
    raw: coverage.raw,
    canonical: coverage.canonical,
    draws: coverage.draws,
    domains: coverage.regions,
    longest: coverage.longest,
    roots: release.roots,
  }
  return (
    <main className="paper science" tabIndex={-1}>
      <div className="intro">
        <span className="eyebrow">
          <Glyph name="research" />
          {t('research')}
        </span>
        <h1>{t('science')}</h1>
        <p>{t('about')}</p>
      </div>
      <section className="question stack">
        <span className="eyebrow">{t('open')}</span>
        <h2>{t('question')}</h2>
        <p>{t('openText')}</p>
        <p>{t('drawText')}</p>
      </section>
      <section className="stack">
        <h2>{t('endgames')}</h2>
        <dl>
          {(Object.keys(metrics) as (keyof typeof metrics)[]).map((k) => (
            <div key={k}>
              <dt>{t(k)}</dt>
              <dd>{number.format(metrics[k])}</dd>
            </div>
          ))}
        </dl>
        <p>{t('inventory')}</p>
        <p>{t('perfect')}</p>
        <p>{t('proofs')}</p>
        <a className="button primary" href={share(deserializeState('100513f.8100000.foxes'), 'D')}>
          {t('tryTable')}
          <Glyph name="arrow" />
        </a>
      </section>
      <section className="stack">
        <h2>{t('path')}</h2>
        <ol>
          {(
            [
              ['foundation', 'foundText'],
              ['structure', 'structureText'],
              ['tree', 'treeText'],
              ['models', 'modelText'],
              ['forkExample', 'forkText'],
              ['quietExample', 'quietText'],
              ['questions', 'further'],
            ] as const
          ).map(([k, desc]) => (
            <li key={k}>
              <h3>{t(k)}</h3>
              <p>{t(desc)}</p>
              {k === 'models' && <p>{t('match')}</p>}
              {k === 'forkExample' && (
                <a href={share(deserializeState('3433f.2400.foxes|3433f.2400.foxes:1'), 'R')}>
                  {t('forkLink')}
                </a>
              )}
              {k === 'quietExample' && (
                <a href={share(deserializeState('65020027.2010.foxes|65010017.2008.hens:1|65010017.2100.foxes:1|65010027.2008.foxes:1|65010027.2010.hens:1|65020027.2010.foxes:1'), 'R')}>
                  {t('quietLink')}
                </a>
              )}
            </li>
          ))}
        </ol>
        <a href="#play">{t('back')}</a>
      </section>
    </main>
  )
}
