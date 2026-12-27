// Isolate the opt-in integration from deployment and intercept all external requests.
import { build } from 'vite'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { headers, services } from '../hosting.ts'
import assert from 'node:assert/strict'
const outDir = '.check/analytics-test'
const script = readFileSync('.check/beacon.js')
const config = { analytics: services().analytics || '0'.repeat(32), rooms: '', github: false }
await build({ define: { __SERVICES__: JSON.stringify(config) }, build: { outDir }, logLevel: 'error' })
writeFileSync(outDir + '/_headers', headers(config))
process.env.FOX_DIST = outDir
const { run, write } = await import('./run.mjs')
await run(async (browser, url) => {
  const report = {
    script: createHash('sha256').update(script).digest('hex'),
    downloads: 0,
    measurements: [],
  }
  const ctx = await browser.newContext({ serviceWorkers: 'block' })
  let block = false
  const marker = 'PRIVATE_TEST_MARKER'
  const attempts = []
  await ctx.route('**/*', async (r) => {
    const request = r.request(),
      u = new URL(request.url())
    if (u.origin === new URL(url).origin && !u.pathname.includes('cdn-cgi')) return r.continue()
    attempts.push(request.url() + ' ' + (request.postData() || '') + JSON.stringify(request.headers()))
    if (u.hostname === 'static.cloudflareinsights.com') {
      report.downloads++
      if (!block)
        return r.fulfill({
          body: script,
          contentType: 'text/javascript',
          headers: { 'Access-Control-Allow-Origin': '*' },
        })
    } else
      report.measurements.push({
        endpoint: u.origin + u.pathname,
        bodyBytes: request.postDataBuffer()?.length,
        method: request.method(),
      })
    return r.abort()
  })
  const p = await ctx.newPage()
  p.setDefaultTimeout(7500)
  const ready = async () => await p.waitForTimeout(650)
  await p.goto(url + '#privacy')
  await ready()
  assert.equal(attempts.length, 0)
  await p.getByRole('button', { name: 'Allow statistics' }).click()
  await ready()
  assert.equal(report.downloads, 1)
  await p.reload()
  await ready()
  await p.locator('nav [href="#puzzles"]').click()
  await p.getByRole('button', { name: 'Show solution' }).waitFor()
  await p.goto(url + '#online?room=' + marker)
  await ready()
  await p.goto(url + '404.html')
  await ready()
  const count = report.downloads
  await p.goto(url + '#analysis?position=' + marker)
  await ready()
  assert.equal(report.downloads, count)
  await p.goto(url + '404.html')
  await p.goto(url + '#online?room=' + marker)
  await ready()
  assert.equal(report.downloads, count)
  block = true
  await p.goto(url + '404.html')
  await p.goto(url + '#play')
  await ready()
  assert(report.downloads > count)
  await p.getByRole('button', { name: 'New game' }).click()
  await p.keyboard.press('Escape')
  await p.locator('a[href="#privacy"]').click()
  await p.getByRole('button', { name: 'Withdraw and reload' }).click()
  await p.getByRole('button', { name: 'Allow statistics' }).waitFor()
  const withdrawn = attempts.length
  await p.reload()
  await ready()
  assert.equal(attempts.length, withdrawn)
  assert(
    !attempts.some((x) => x.includes(marker) || x.includes('#puzzles') || x.includes('catalogue.json')),
  )
  assert(attempts.some(x=>x.includes(config.analytics)),'Beacon must use the configured public site identifier')
  report.configured = Boolean(services().analytics)
  report.intercepted = true
  write('analytics', report)
  console.log(report)
  assert(report.measurements.some((x) => x.method === 'POST'))
  await ctx.close()
})
