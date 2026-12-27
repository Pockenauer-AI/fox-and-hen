import type { GameState } from '../src/engine/index.ts'
import type { Decision } from './protocol.ts'
import { gauge, evaluation } from './explain.ts'
import { useText } from './language.ts'
export const score = (n: number) =>
  new Intl.NumberFormat(document.documentElement.lang, {
    maximumFractionDigits: 2,
    signDisplay: 'exceptZero',
  }).format(n)

export function Assessment({ d, busy, side }: { d?: Decision; busy: boolean; side: GameState['turn'] }) {
  const t = useText(),
    mark = gauge(d)
  const certified = d && ['exact', 'winning', 'safe'].includes(d.assurance)
  return (
    <div
      className={'assessment' + (certified ? ' proven' : '')}
      role="status"
      aria-atomic
      aria-live={busy ? 'off' : 'polite'}
    >
      <strong>{t(evaluation(d))}</strong>
      {d && mark !== undefined && d.score !== undefined ? (
        <>
          <p>
            {t('estimate')} · {score(d.score)}
          </p>
          <div className="gauge" role="img" aria-label={t('estimateLabel', t(evaluation(d)))}>
            <b>{t('foxes')}</b>
            <div>
              <i style={{ left: mark + '%' }} />
            </div>
            <b>{t('hens')}</b>
          </div>
        </>
      ) : d?.assurance === 'exact' ? (
        d.outcome === 'DRAW' ? (
          <p>{t('bothSafe')}</p>
        ) : (
          d.dtm != null && d.dtm > 0 && <p>{t(d.dtm === 1 ? 'optimalTurn' : 'optimalTurns', d.dtm)}</p>
        )
      ) : d?.assurance === 'winning' && d.upper ? (
        <p>{t(d.upper === 1 ? 'boundOne' : 'boundWin', d.upper)}</p>
      ) : d?.assurance === 'safe' ? (
        <p>{t('safeFor', t(side))}</p>
      ) : d ? (
        <p>{t(d.assurance)}</p>
      ) : busy ? (
        <p>{t('searching')}</p>
      ) : null}
      {certified && (
        <details>
          <summary>{t('evidenceInfo')}</summary>
          <p>{t('turnUnit')}</p>
          <p>{t('trusted')}</p>
        </details>
      )}
    </div>
  )
}
export type Report = { index: number; d: Decision }
export function ReviewPlot({ reports, total }: { reports: Report[]; total: number }) {
  const t = useText()
  const points = reports.filter(({ d }) => !d.limited && gauge(d) !== undefined)
  if (points.length < 2 || new Set(points.map((x) => x.d.engine)).size !== 1) return null
  const x = (i: number) => 8 + (284 * i) / total
  return (
    <figure className="graph">
      <figcaption>{t('graphNote')}</figcaption>
      <div>
        <b>{t('hens')}</b>
        <svg viewBox="0 0 300 88" aria-label={t('timeline')} role="img">
          <path d="M1 44H299" fill="none" stroke="#847557" strokeDasharray="3 4" />
          {points.map(({ index, d }) => {
            const y = 84 - 0.8 * gauge(d)!
            return (
              <circle
                key={index}
                cx={x(index)}
                cy={y}
                r={total > 75 ? 1.8 : 4}
                fill={y < 44 ? '#8a5c08' : '#9e3f22'}
              >
                <title>{t('graphPoint', index, score(d.score!))}</title>
              </circle>
            )
          })}
        </svg>
        <b>{t('foxes')}</b>
      </div>
      <div className="axis">
        <span>0</span>
        <span>{total}</span>
      </div>
    </figure>
  )
}
