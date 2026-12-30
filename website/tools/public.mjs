// Same probe on the locally served build and on a real Pages production origin.
// There is no request mocking. Timings are observed in the test context only.
import assert from 'node:assert/strict'
import { run, write, shotsDir, dir } from './run.mjs'
import { initial, fresh, pack, key, share, unpack } from '../session.ts'
import { createInitialState, deserializeState, hashState, isLegalMove } from '../../src/engine/index.ts'
import { inventory, inspectHost } from './distribution.mjs'
const samples = []
await run(async (browser, url, src) => {
  if (!process.env.FOX_ORIGIN) write('local-host', await inspectHost(url, inventory(dir)))
  const output = {
    browser: browser.version(),
    headed: process.env.FOX_HEADED === '1',
    url,
    samples,
    requests: [],
    transfers: [],
    errors: [],
    warnings: [],
  }
  for (const phone of [false, true]) {
    const ctx = await browser.newContext(
      phone
        ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
        : { viewport: { width: 1440, height: 900 } },
    )
    const p = await ctx.newPage()
    p.setDefaultTimeout(22000)
    p.on('pageerror', (e) => output.errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') output.errors.push(m.text())
      if (m.type() === 'warning') output.warnings.push(m.text())
    })
    ctx.on('request', (req) => {
      const u = new URL(req.url())
      if (u.protocol === 'data:') return
      output.requests.push([req.method(), u.pathname, req.resourceType()])
      if (u.origin !== new URL(url).origin || u.search || req.method() !== 'GET')
        output.errors.push('Unexpected request ' + u.origin + u.pathname)
    })
    ctx.on('response', (res) => {
      if (res.status() >= 400) output.errors.push(res.status() + ' ' + res.url())
    })
    const sizes = []
    ctx.on('requestfinished', (request) => {
      const path = new URL(request.url()).pathname
      if (!/\.(bin|json)$|worker-.*\.js$/.test(path)) return
      const transfer = { phone, path, ms: request.timing().responseEnd }
      output.transfers.push(transfer)
      // Chromium can report zero or a negative sentinel on cached and worker requests.
      sizes.push(
        request.sizes().then(
          (s) => { transfer.bodyBytes = s.responseBodySize > 0 ? s.responseBodySize : null },
          () => { transfer.bodyBytes = null },
        ),
      )
    })
    await p.addInitScript(() => {
      const t = (window.measure = { tasks: [], workers: [], jobs: [] })
      new PerformanceObserver((e) => {
        for (const r of e.getEntries()) t.tasks.push([r.startTime, r.duration])
      }).observe({ type: 'longtask', buffered: true })
      const observer = new MutationObserver(() => {
        if (!document.querySelector('.play .board')) return
        if (!t.dom) {
          t.dom = performance.now()
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              const el = document.querySelector('.play .board')
              if (el?.getBoundingClientRect().width > 0 && getComputedStyle(el).visibility === 'visible')
                t.boardFrame = performance.now()
            }),
          )
        }
        if (document.querySelector('.play .hit.enabled')) {
          t.enabled = performance.now()
          observer.disconnect()
        }
      })
      observer.observe(document, { subtree: true, childList: true, attributes: true })
      window.Worker = class extends Worker {
        constructor(...args) {
          super(...args)
          this.calls = new Map()
          const row = { created: performance.now() }
          t.workers.push(row)
          this.addEventListener('message', ({ data: m }) => {
            row.firstMessage ??= performance.now() - row.created
            const job = this.calls.get(m.id)
            if (job && m.result)
              Object.assign(job, {
                ms: performance.now() - job.start,
                engine: m.result.engine,
                assurance: m.result.assurance,
              })
          })
        }
        postMessage(r, ...args) {
          const row = { kind: r.job.kind, start: performance.now() }
          if (r.job.kind === 'move' && ['style', 'engine', 'book'].some((k) => k in r.job))
            throw Error('Obsolete opponent preference')
          this.calls.set(r.id, row)
          t.jobs.push(row)
          return super.postMessage(r, ...args)
        }
      }
    })
    const press = (name, root = p) => root.getByRole('button', { name, exact: true }).click()
    const footer = (k) => p.locator('footer [href="#' + k + '"]').click()
    const nav = (k) => p.locator('nav [href="#' + k + '"]').click()
    const settings = () => p.locator('.utilities a').click()
    const dialog = p.locator('dialog')
    const cell = (name) => p.locator('[data-cell=' + name + ']')
    const saved = () => p.evaluate((key) => JSON.parse(localStorage.getItem(key)), key)
    const board = async () => {
      await p.waitForFunction(() => window.measure.boardFrame && window.measure.enabled)
    }
    const clickTime = async (cb) => {
      const start = performance.now()
      await cb()
      return Math.round(performance.now() - start)
    }
    const report = { phone }
    samples.push(report)
    for (const load of ['cold', 'reload']) {
      if (load === 'cold') await p.goto(url)
      else await p.reload()
      await board()
      // Check real input separately from the DOM-ready and animation-frame estimates.
      await cell('A4').click()
      await p.locator('[data-cell=A3].enabled').waitFor()
      await p.evaluate(() => (window.measure.selection = performance.now()))
      await p.screenshot({
        path: shotsDir + 'first-' + load + (phone ? '-mobile' : '-desktop') + '.png',
      })
      await p.evaluate(() => (window.measure.capture = performance.now()))
      await cell('A4').click()
      await p.evaluate(() => document.fonts.ready)
      await p.waitForTimeout(1400)
      report[load] = await p.evaluate(() => {
        const n = performance.getEntriesByType('navigation')[0]
        const assets = [n, ...performance.getEntriesByType('resource')].map((e) => [
          new URL(e.name).pathname,
          e.transferSize,
          e.encodedBodySize,
        ])
        return {
          ...window.measure,
          document: n.responseEnd,
          loaded: n.loadEventEnd,
          paint: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
          assets,
          bytes: assets.reduce((n, a) => n + a[1], 0),
        }
      })
      assert.equal(await p.evaluate(() => localStorage.length), 0)
    }
    await settings()
    await press('Allow local saving')
    await p.waitForFunction((k) => localStorage.getItem(k) !== null, key)
    await nav('play')
    report.hint = await clickTime(async () => {
      await press('Hint')
      await press('Show move')
    })
    report.reply = await clickTime(async () => {
      await press('Play this move')
      await p.locator('.records button').nth(1).waitFor()
    })
    assert.equal(unpack((await saved()).game).history.index, 2)
    await press('Undo')
    report.warmHint = await clickTime(async () => {
      await press('Hint')
      await press('Show move')
    })
    await press('Play this move')
    await p.locator('.records button').nth(1).waitFor()
    report.engine = await p.evaluate(() => window.measure)

    await p.reload()
    await p.locator('.records button').nth(1).waitFor()
    await p.locator('.records button').first().click()
    await press('Back to game')
    await nav('analysis')
    await p.locator('.gauge').waitFor()
    await p.locator('.studyTools > details').last().locator('summary').click()
    assert.equal(await p.locator('.studyTools select').count(), 0)
    const certified = p.getByRole('switch', { name: 'Certified only' })
    await certified.click()
    assert(await certified.isChecked())
    await certified.click()
    await p.locator('.gauge').waitFor()
    // Keep cold asset and controller regression tests independent of the UI.
    const state = createInitialState()
    for (const [engine, label] of [['neural', 'H7-v1/H4'], ['specialist', 'H6-noValue'], ['auto', 'book']]) {
      const job = { kind: 'control', variant: 'D', level: 'hard', ms: 175, engine, state, book: engine === 'auto' }
      const d = await p.evaluate(({src, job, hash}) => new Promise((resolve, reject) => {
        const w = new Worker(src, {type: 'module'})
        const timeout = setTimeout(() => { w.terminate(); reject(Error('Control timeout')) }, 16000)
        w.onmessage = ({data}) => {
          if (!data.result && !data.error) return
          clearTimeout(timeout)
          w.terminate()
          if (data.error || data.hash !== hash) reject(Error('Invalid control response'))
          else resolve(data.result)
        }
        w.postMessage({id: 1, hash, job})
      }), {src, job, hash: hashState(state)})
      assert.equal(d.engine, label)
      assert(isLegalMove(state, d.move) && !d.limited)
    }
    await nav('learn')
    await press('Try the tutorial')
    await cell('A4').press('Enter')
    await cell('A3').press('Space')
    await p.locator('.answer').waitFor()
    await nav('research')
    await p.locator('.science a').first().click()
    await p.getByText('Victory in 69 turns with best play').waitFor()
    assert.equal(new URL(p.url()).hash, share(deserializeState('100513f.8100000.foxes'), 'D'))
    await p.reload()
    await p.getByText('Victory in 69 turns with best play').waitFor()
    await nav('research')
    const example = share(deserializeState('3433f.2400.foxes|3433f.2400.foxes:1'), 'R')
    const link = p.getByRole('link', { name: 'Explore the capture choices', exact: true })
    assert.equal(await link.getAttribute('href'), example)
    await link.click()
    await p.getByText('Victory in 3 turns with best play', { exact: true }).first().waitFor()
    assert.equal(new URL(p.url()).hash, example)
    ;(output.captureExamples ??= []).push({ phone, example })
    for (const lang of ['en', 'de']) {
      if (lang === 'de') await press('Language')
      await p.waitForFunction((l) => document.documentElement.lang === l, lang)
      await nav('research')
      const quiet = share(deserializeState('65020027.2010.foxes|65010017.2008.hens:1|65010017.2100.foxes:1|65010027.2008.foxes:1|65010027.2010.hens:1|65020027.2010.foxes:1'), 'R')
      const label = lang === 'de' ? 'Den Gewinnzug finden' : 'Find the winning move'
      const study = p.getByRole('link', { name: label, exact: true })
      assert.equal(await study.getAttribute('href'), quiet)
      await study.click()
      const distance = lang === 'de' ? 'Sieg in 13 Zügen bei optimalem Spiel' : 'Victory in 13 turns with best play'
      await p.locator('.assessment.proven').getByText(distance, { exact: true }).waitFor()
      assert.equal(new URL(p.url()).hash, quiet)
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
      ;(output.quietExamples ??= []).push({ phone, lang, quiet })
      for (const name of ['credits', 'legalNotice', 'privacy']) {
        await footer(name)
        await p.locator('.disclosure h1').waitFor()
        if (name === 'credits') await p.locator('a[href="./licences.txt"]').waitFor()
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth === document.documentElement.clientWidth,
          ),
        )
        if (lang === 'de' && name === 'privacy')
          await p.screenshot({
            path: shotsDir + 'privacy-' + (phone ? 'mobile' : 'desktop') + '.png',
            fullPage: true,
          })
      }
    }
    await p.reload()
    await p.waitForFunction(() => document.documentElement.lang === 'de')
    await p.locator('.utilities button').click()
    await press('Stop saving and erase')
    await press('Delete', dialog)
    assert.equal(await saved(), null)
    await p.reload()
    assert.equal(await p.evaluate(() => localStorage.length), 0)
    await nav('play')
    await press('New game')
    await press('Master', dialog)
    await press('Start game', dialog)
    await cell('B4').click()
    await cell('B3').click()
    await p.getByRole('heading', { name: 'Computer is thinking…' }).waitFor()
    await p.waitForTimeout(200)
    report.cancel = await clickTime(async () => {
      await press('Undo')
      await p.getByRole('heading', { name: 'Your turn' }).waitFor()
    })
    await p.waitForTimeout(3100)
    assert.equal(await p.locator('.records button').count(), 0)
    await press('New game')
    await press('Foxes', dialog)
    await press('Hard', dialog)
    await press('Start game', dialog)
    await p.locator('.records button').first().waitFor()
    await p.reload()
    await press('New game')
    await press('Two players', dialog)
    await press('Start game', dialog)
    await cell('B4').click()
    await cell('B3').click()
    await p.getByRole('heading', { name: 'Capture required' }).waitFor()
    await cell('C3').click()
    await cell('A3').click()
    assert.equal(await saved(), null)
    // A pre-W5 save is untouched until explicitly loaded.
    const old = {
      version: 1,
      prefs: { ...initial, lang: 'de', defaults: { ...initial.defaults, style: 'optimal', engine: 'classic', book: true } },
      game: { ...pack(fresh(initial.defaults)), config: { ...initial.defaults, style: 'aggressive', engine: 'neural' } },
      archive: [],
    }
    await p.evaluate(([k, val]) => localStorage.setItem(k, JSON.stringify(val)), [key, old])
    await p.reload()
    await settings()
    assert.equal(await p.evaluate(() => document.documentElement.lang), 'en')
    await press('Allow local saving')
    await press('Resume', dialog)
    await p.waitForFunction(() => document.documentElement.lang === 'de')
    assert.equal((await saved()).prefs.lang, 'de')
    assert.deepEqual((await saved()).prefs.defaults, initial.defaults)
    assert.deepEqual((await saved()).game.config, initial.defaults)
    assert.deepEqual(await ctx.cookies(), [])
    await Promise.all(sizes)
    await ctx.close()
    console.log({
      phone,
      cold: report.cold.boardFrame,
      warm: report.reload.boardFrame,
      hint: report.hint,
      reply: report.reply,
      cancel: report.cancel,
    })
  }
  write('public', output)
  assert.deepEqual(output.errors, [])
  assert(output.requests.some(([, path]) => /worker-.*js/.test(path)))
  for (const asset of ['v1', 'noValue', 'H5', 'd', 'sparse', 'book'])
    assert(
      output.requests.some(([, path]) => path.includes('/assets/' + asset + '-')),
      asset,
    )
})
