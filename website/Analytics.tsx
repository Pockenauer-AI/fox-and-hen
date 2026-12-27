import { useState } from 'react'
import { service } from './services.ts'
import { useText } from './language.ts'
export const consent = 'fox-hen.measure.v1'
function enabled() {
  try {
    return localStorage.getItem(consent) === 'yes'
  } catch {
    return false
  }
}
const sensitive = () =>
  !!location.search || location.hash.includes('?') || !!document.referrer.match(/[?#]/)
let loaded = false
export function startAnalytics() {
  if (!service.analytics || loaded || !enabled() || sensitive()) return
  // Changing the preference in a different tab must also stop the active beacon.
  window.addEventListener('storage', (e) => {
    if ((!e.key || e.key === consent) && !enabled()) location.reload()
  })
  loaded = true
  const tag = document.createElement('script')
  tag.type = 'module'
  tag.referrerPolicy = 'no-referrer'
  tag.crossOrigin = 'anonymous'
  tag.setAttribute('data-cf-beacon', JSON.stringify({ token: service.analytics, spa: false }))
  tag.src = 'https://static.cloudflareinsights.com/beacon.min.js'
  document.head.appendChild(tag)
}
export function Analytics() {
  const t = useText(),
    [on, set] = useState(enabled),
    [error, fail] = useState(false)
  return (
    <section className="stack storage">
      <h2>{t('statsTitle')}</h2>
      <p>{t('metricsInfo')}</p>
      {service.analytics ? (
        <button
          onClick={() => {
            try {
              if (on) {
                localStorage.removeItem(consent)
                location.reload()
                return
              }
              localStorage.setItem(consent, 'yes')
              set(true)
              startAnalytics()
            } catch {
              fail(true)
            }
          }}
        >
          {t(on ? 'denyMetrics' : 'allowMetrics')}
        </button>
      ) : (
        <p>{t('statsOff')}</p>
      )}
      {error && <p role="alert">{t('storageError')}</p>}
    </section>
  )
}
