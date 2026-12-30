// Run against the built site. All state and measurements stay in the test browser.
import assert from 'node:assert/strict'
import { run, write, shotsDir } from './run.mjs'
import {
  createInitialState,
  deserializeState,
  positionKey,
  inspect,
  nodes,
} from '../../src/engine/index.ts'
import { code } from '../../src/exact/schema.ts'
import { repetition } from '../../src/engine/repetition.ts'
import { key, initial, fresh, unpack, pack, play, at, share } from '../session.ts'
import { lessons } from '../lessons.ts'
const start = createInitialState()
const config = initial.defaults
const local = { ...config, mode: 'local' }
const label = (i) => 'ABCDEFG'[nodes[i].x] + (nodes[i].y + 1)
const q = (xs, f) => [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) * f)]
const stats = (xs) => ({ n: xs.length, median: q(xs, 0.5), p95: q(xs, 0.95), max: Math.max(...xs) })
await run(async (browser, url) => {
  const out = {
    browser: browser.version(),
    errors: [],
    warnings: [],
    workers: 0,
    closed: 0,
    heap: [],
    shots: [],
    cycles: 0,
    completed: 0,
    edits: 0,
    switchMs: [],
    layout: [],
  }
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
  })
  const p = await ctx.newPage()
  await p.addInitScript(() => localStorage.setItem('fox-hen.save.v1', 'yes'))
  p.setDefaultTimeout(9000)
  p.on('pageerror', (e) => out.errors.push(String(e)))
  p.on('console', (m) => {
    if (m.type() === 'error') out.errors.push(m.text())
    if (m.type() === 'warning') out.warnings.push(m.text())
  })
  p.on('worker', (w) => {
    out.workers++
    w.on('close', () => out.closed++)
  })
  const requests = []
  ctx.on('request', (req) => {
    const file = new URL(req.url()).pathname.split('/').at(-1)
    if (/^(d|sparse|v1|book|noValue|H5|h8v)-/.test(file)) requests.push(file)
  })
  // Observe the actual messages without changing request or response content.
  await p.addInitScript(() => {
    const Native = window.Worker
    window.calls = []
    window.frames = []
    let prev = performance.now()
    const tick = (t) => {
      if (t > prev) window.frames.push(t - prev)
      prev = t
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    window.Worker = class extends Native {
      constructor(...a) {
        super(...a)
        this.jobs = new Map()
        this.addEventListener('message', ({ data: m }) => {
          if (!m.result && !m.error) return
          const row = this.jobs.get(m.id)
          if (row)
            Object.assign(row, {
              ms: performance.now() - row.start,
              source: m.result?.source,
              engine: m.result?.engine,
              depth: m.result?.depth,
              assurance: m.result?.assurance,
              action: m.result?.move,
              error: m.error,
            })
        })
      }
      postMessage(req, ...args) {
        const row = {
          start: performance.now(),
          kind: req.job.kind,
          name: req.job.engine,
          level: req.job.level,
        }
        this.jobs.set(req.id, row)
        window.calls.push(row)
        return super.postMessage(req, ...args)
      }
    }
  })
  const gc = await ctx.newCDPSession(p)
  const heap = async (label) => {
    await gc.send('HeapProfiler.collectGarbage')
    out.heap.push({
      label,
      used: await p.evaluate(() => performance.memory.usedJSHeapSize),
      live: p.workers().length,
    })
  }
  const click = (name, root = p) => root.getByRole('button', { name, exact: true }).click()
  const modal = p.locator('dialog')
  const cell = (name) => p.locator('[data-cell=' + name + ']')
  const nav = (name) => p.locator('nav [href="#' + name + '"]').click()
  const shot = async (n) => {
    await p.evaluate(() => document.fonts.ready)
    await p.mouse.move(1, 1)
    await p.screenshot({ path: shotsDir + n + '.png' })
    out.shots.push(n)
  }
  const saved = () => p.evaluate((key) => JSON.parse(localStorage.getItem(key)), key)
  const install = async (game, prefs = initial) => {
    await p.goto(url + 'test')
    await p.evaluate(
      ([key, game, prefs]) =>
        localStorage.setItem(key, JSON.stringify({ version: 1, game, prefs, archive: [] })),
      [key, pack(game), prefs],
    )
    await p.goto(url)
    await p.locator('.play .board').waitFor()
  }
  const check = async (index) => {
    await p.waitForFunction(
      ([k, i]) => JSON.parse(localStorage.getItem(k)).game.index === i,
      [key, index],
    )
    const doc = (await saved()).game
    assert.equal(doc.index, index)
    assert.deepEqual(JSON.parse(JSON.stringify(pack(unpack(doc), true))), doc)
    return doc
  }
  const turn = async () => {
    // Keep an actual search pending for the cancellation tests.
    await cell('D4').click()
    await cell('D3').click()
    await p.locator('h1.thinking').waitFor()
  }
  const sw = async (choice) => {
    await click(choice, modal)
    await click('Apply to this game', modal)
    await modal.waitFor({ state: 'detached' })
  }
  const change = () => p.locator('.levelLink').click()
  const restart = async () => {
    await click('Restart')
    await click('Restart', modal)
    await check(0)
  }
  const layout = async (name) => {
    const row = await p.evaluate(() => {
      const dlg = document.querySelector('dialog'),
        frame = document.querySelector('.frame')?.getBoundingClientRect()
      const overflow = [...document.querySelectorAll('button,section,select,dialog')]
        .filter(
          (el) =>
            el.offsetWidth &&
            (el.getBoundingClientRect().right > innerWidth + 1 ||
              el.getBoundingClientRect().left < -1 ||
              el.scrollWidth > el.clientWidth + 2),
        )
        .map((el) => el.textContent.slice(0, 40))
      return {
        w: innerWidth,
        h: innerHeight,
        scroll: document.documentElement.scrollWidth,
        board: frame?.width,
        overflow,
        dialog: dlg && [dlg.clientHeight, dlg.scrollHeight, getComputedStyle(dlg).overflowY],
      }
    })
    out.layout.push({ name, ...row })
    assert(row.scroll === row.w && !row.overflow.length, JSON.stringify({ name, ...row }))
    if (row.dialog) assert(row.dialog[0] < row.h && ['auto', 'scroll'].includes(row.dialog[2]))
  }
  await install(fresh({ ...config, level: 'master' }))
  // The original B4-B3 position has a single compulsory reply. Exercise
  // that path separately before testing a move with eight legal replies.
  await cell('B4').click()
  await cell('B3').click()
  const forced = await check(2)
  out.forced = await p.evaluate(() => window.calls.at(-1))
  assert.equal(out.forced.engine, 'forced')
  assert.equal(out.forced.level, 'master')
  assert.equal(out.forced.source, 'notRequested')
  assert.equal(out.forced.depth, 0)
  assert.deepEqual(forced.moves, ['14>7|', '8>6|7'])
  assert.equal(code(out.forced.action), forced.moves[1])
  await restart()
  await turn()
  await p.waitForTimeout(350)
  console.log('Master in progress', await p.evaluate(() => ({
    elapsed: window.calls.map((x) => ({...x, elapsed: performance.now() - x.start})),
    visible: document.visibilityState,
    title: document.querySelector('.play h1')?.textContent,
  })))
  assert.equal(
    await p.locator('h1.thinking').evaluate((e) => getComputedStyle(e, '::before').animationName),
    'none',
  )
  const first = await check(1)
  assert.equal(inspect(at(unpack(first).history), repetition).moves.length, 8)
  const before = Date.now()
  await change()
  await modal.waitFor()
  out.switchMs.push(Date.now() - before)
  await shot('difficulty')
  await sw('Beginner')
  const reply = await check(2)
  assert.equal(reply.config.level, 'beginner')
  out.reply = await p.evaluate(() => window.calls.at(-1))
  assert.equal(out.reply.engine, 'random')
  assert.equal(reply.date, first.date)
  assert.equal(reply.moves[0], first.moves[0])
  assert.equal((await saved()).prefs.defaults.level, 'intermediate')
  await p.waitForTimeout(3100)
  assert.deepEqual(await check(2), reply)
  await click('Undo')
  const back = await check(0)
  await change()
  await sw('Master')
  const switched = await check(0)
  assert.deepEqual(switched, { ...back, config: { ...back.config, level: 'master' } })
  await click('Redo')
  await check(2)
  await click('Undo')
  await turn()
  await click('Pause')
  await change()
  await sw('Easy')
  await p.getByText('Computer paused').waitFor()
  await p.waitForTimeout(400)
  await check(1)
  await click('Resume')
  await check(2)
  await click('Undo')
  await change()
  await sw('Master')
  await turn()
  await p.waitForTimeout(250)
  await restart()
  await p.waitForTimeout(3070)
  await check(0)
  assert.equal(p.workers().length, 0)
  console.log('Difficulty, redo, pause and Master restart passed')
  await install(fresh(local))
  await cell('B4').click()
  await cell('B3').click()
  await cell('C3').click()
  await cell('A3').click()
  const position = await check(2)
  for (let i = 0; i < 14; i++) {
    await click('Undo')
    await click('Redo')
  }
  assert.deepEqual(await check(2), position)
  await p.reload()
  await p.locator('.records button').nth(1).waitFor()
  assert.deepEqual(await check(2), position)
  for (let i = 0; i < 10; i++) {
    await click('Hint')
    await click('Cancel', p.locator('.hintBox'))
  }
  assert.deepEqual(await check(2), position)
  assert.equal(await p.locator('.guide').count(), 0)
  await restart()
  await p.waitForTimeout(1000)
  assert.equal(p.workers().length, 0)
  await heap('before repeated play')
  // Create 30 distinct live matches and restart each once on a nonempty board.
  for (let i = 0; i < 30; i++) {
    await click('New game')
    if (i === 0) await click('Two players', modal)
    await click('Start game', modal)
    await cell('A4').click()
    await cell('A3').click()
    await check(1)
    await restart()
    out.cycles++
    if (out.cycles % 10 === 0) await heap('after ' + out.cycles)
  }
  out.undoPairs = 14
  out.cancelledHints = 10
  console.log('Cycles', out.cycles, out.heap)
  await cell('B4').click()
  await cell('B3').click()
  await cell('C3').click()
  await cell('A3').click()
  const recorded = await check(2)
  await nav('analysis')
  const ready = async () => {
    await p.locator('.controls .primary').waitFor()
    await p.locator('.gauge').waitFor()
  }
  await ready()
  const advanced = p.locator('.studyTools > details').last()
  await advanced.locator('summary').click()
  const statsStart = requests.length
  const proofOnly = advanced.getByRole('switch', { name: 'Certified only' })
  assert.equal(await advanced.locator('select').count(), 0)
  for (let i = 0; i < 4; i++) {
    await proofOnly.click()
    const finished = p.locator('.assessment[aria-live="polite"]')
    await finished.getByText('No certified move available', { exact: true }).waitFor()
    assert.equal(await finished.locator('.gauge').count(), 0)
    assert(await proofOnly.isChecked())
    await proofOnly.click()
    await ready()
    assert(!(await proofOnly.isChecked()))
    await click('Analyze')
    await ready()
  }
  out.assetsDuringSwitches = requests.slice(statsStart)
  assert.equal(out.assetsDuringSwitches.filter((x) => /^(h8v|v1)-/.test(x)).length, 0)
  for (let i = 0; i < 3; i++) {
    await click('Quick review')
    await p.getByText('Review complete', { exact: true }).waitFor()
    assert((await p.locator('.graph circle').count()) >= 2)
  }
  // An old review at this cursor must not suppress a new quick analysis.
  await proofOnly.click()
  await p.locator('.assessment[aria-live="polite"]')
    .getByText('No certified move available', { exact: true }).waitFor()
  assert.equal(await p.locator('.graph circle, .assessment .gauge').count(), 0)
  await proofOnly.click()
  await ready()
  await click('Deep review')
  await p.locator('progress').waitFor()
  await nav('learn')
  await p.locator('.learnPage').waitFor()
  await nav('research')
  await p.locator('.science').waitFor()
  await nav('play')
  assert.deepEqual(await check(2), recorded)
  await nav('analysis')
  await ready()
  for (let i = 0; i < 6; i++) {
    await click('Edit position')
    await click('Clear board')
    await click('Starting position')
    await click('Remove')
    await cell(i % 2 ? 'A4' : 'G4').click()
    await click('Use position')
    await ready()
    out.edits++
  }
  await p.locator('.controls select').selectOption('deep')
  await click('Analyze')
  await p.waitForTimeout(220)
  await nav('play')
  await p.locator('.play').waitFor()
  assert.deepEqual(await check(2), recorded)
  await p.waitForTimeout(3070)
  assert.equal(p.workers().length, 0)
  const calls = await p.evaluate(() => window.calls)
  assert(!calls.some((x) => x.error))
  out.calls = calls
  out.latencies = ['H8V', 'A', 'certified'].map((name) => ({
    name,
    ...stats(calls.filter((x) => x.engine === name && x.kind === 'analyse').map((x) => x.ms)),
  }))
  out.frames = stats(await p.evaluate(() => window.frames))
  await heap('after analysis and navigation')
  out.reviewPasses = 3
  console.log('Searches and review passed', out.latencies)

  // Warm exact decisions on one live worker.
  await install(fresh(local, deserializeState('100513f.8100000.foxes')))
  const initialRequests = requests.length
  for (let i = 0; i < 20; i++) {
    await click('Hint')
    await click('Show move')
    await p.getByText('Proven optimal', { exact: true }).waitFor()
    await click('Cancel', p.locator('.hintBox'))
  }
  out.assetsDuringHints = requests.slice(initialRequests)
  assert.equal(out.assetsDuringHints.filter((x) => x.startsWith('d-')).length, 1)
  assert.equal(out.assetsDuringHints.filter((x) => x.startsWith('sparse-')).length, 1)
  const probes = await p.evaluate(() => window.calls)
  assert.equal(probes.length, 20)
  assert(probes.every((x) => x.assurance === 'exact'))
  out.probes = { cold: probes[0].ms, warm: stats(probes.slice(1).map((x) => x.ms)) }
  await check(0)
  // Verify multiple complete games and an interrupted human jump.
  await install(fresh(local, lessons[6].s))
  for (let i = 0; i < 5; i++) {
    await cell('D4').click()
    await cell('D3').click()
    await p.locator('.result').waitFor()
    await check(1)
    out.completed++
    await modal.getByRole('button', { name: 'Play again', exact: true }).click()
  }
  assert((await saved()).archive.length >= 5)
  await install(fresh({ ...config, side: 'foxes' }, lessons[4].s))
  await cell('C1').click()
  await cell('E1').click()
  await change()
  await sw('Beginner')
  await p.locator('.destination').first().waitFor()
  assert.equal(await cell('C3').getAttribute('aria-disabled'), 'false')
  assert.equal((await check(0)).moves.length, 0)
  await cell('C3').click()
  assert.equal((await check(2)).moves[0], lessons[4].answer)
  let long = fresh({ ...local, variant: 'D' }, deserializeState('37f.140000000.hens'))
  for (let i = 0; i < 80; i++) {
    const m = inspect(at(long.history)).moves.find(
      (m) => code(m) === ['6>7|', '30>31|', '7>6|', '31>30|'][i % 4],
    )
    long = play(long, m)
  }
  await install(long)
  const rows = p.locator('.records')
  await p.waitForFunction(() => {
    const e = document.querySelector('.records')
    return e && Math.abs(e.scrollHeight - e.scrollTop - e.clientHeight) < 2
  })
  await rows.locator('button').nth(8).click()
  await p.getByText('Reviewing a position', { exact: true }).waitFor()
  await p.waitForTimeout(300)
  assert.equal(await rows.locator('.current small').first().innerText(), '9.')
  await check(80)
  await click('Back to game')
  assert.equal((await check(80)).moves.length, 80)
  await layout('long history')
  out.longHistory = 80
  console.log('Warm tablebase, completed games and history passed')
  // Reduced-width 200% reflow equivalent and a short landscape viewport.
  await p.setViewportSize({ width: 640, height: 400 })
  await layout('reflow Play')
  await click('New game')
  await modal.locator('summary').click()
  await layout('reflow new game')
  await modal.locator('.primary').scrollIntoViewIfNeeded()
  assert(await modal.evaluate((e) => e.scrollTop > 0))
  await p.keyboard.press('Escape')
  await nav('analysis')
  await p.locator('.option').first().waitFor()
  await layout('reflow Analysis')
  await p.setViewportSize({ width: 844, height: 390 })
  await install(fresh({ ...config, level: 'master' }), { ...initial, lang: 'de' })
  await change()
  await layout('landscape difficulty')
  await p.keyboard.press('Escape')
  await p.setViewportSize({ width: 360, height: 800 })
  await layout('narrow German play')
  await change()
  await layout('German difficulty')
  await shot('difficulty-de')
  await p.keyboard.press('Escape')
  await install(fresh(local, lessons[4].s), { ...initial, lang: 'de' })
  await click('Tipp')
  await click('Zug zeigen')
  await click('Zug erklären')
  await layout('German multi hint')
  await shot('hint-de')
  const rect = await p.locator('.hintBox').boundingBox()
  assert(rect.y + rect.height <= 801)
  assert((await p.locator('.frame').boundingBox()).y >= 0)
  await cell('C1').click()
  await cell('E1').click()
  await cell('C3').click()
  await check(1)
  await layout('German multi history')
  await nav('learn')
  await click('Anleitung starten')
  for (const [i, l] of lessons.entries()) {
    const m = inspect(l.s).moves.find((x) => code(x) === l.answer)
    const path = i === 1 ? [13, 20] : [m.from, ...m.path]
    if (!i) {
      await cell('G4').click()
      await cell('G3').click()
      await p.locator('.exercise .problem').waitFor()
    }
    for (const id of path) await cell(label(id)).click()
    await p.locator('.answer').waitFor()
    await layout('German lesson ' + (i + 1))
    if (i < 7) await click('Nächste Lektion')
  }
  await install(fresh(local, lessons[6].s), { ...initial, lang: 'de' })
  await cell('D4').click()
  await cell('D3').click()
  await p.locator('.result').waitFor()
  await layout('German game end')
  await shot('game-over-de')
  // Confirm switched coordinate preferences survive reload, including flipped labels.
  await install(fresh({ ...config, side: 'foxes', level: 'beginner' }, lessons[4].s), {
    ...initial,
    orientation: 'player',
  })
  await nav('analysis')
  await p.locator('.coords').waitFor()
  assert.equal(await p.locator('.coords text').first().getAttribute('x'), '540')
  await p.locator('.utilities a').click()
  await p.getByRole('switch', { name: 'Analysis coordinates' }).click()
  await nav('analysis')
  await p.reload()
  await p.locator('.option').first().waitFor()
  assert.equal(await p.locator('.coords').count(), 0)
  await nav('learn')
  await p.locator('.coords').waitFor()
  assert.equal(await p.locator('.coords text').first().getAttribute('x'), '60')
  assert.equal((await saved()).prefs.analysisCoordinates, false)
  await p.goto(url + share(start, 'D').replace('v=2', 'v=99'))
  await p.locator('.evaluationBox [role=alert]').waitFor()
  await check(0)
  await p.setViewportSize({ width: 1440, height: 900 })
  console.log('German, orientation, lessons, reflow passed')
  // Real UI failure isolation, with network faults confined to a disposable context.
  const faults = await browser.newContext()
  const f = await faults.newPage()
  f.setDefaultTimeout(9000)
  const expected = []
  f.on('pageerror', (e) => out.errors.push(String(e)))
  f.on('console', (m) => {
    if (m.type() === 'error') expected.push(m.text())
  })
  await f.route('**/assets/d-*', (route) => route.abort())
  await f.route('**/assets/h8v-*', (route) => route.abort())
  await f.goto(url + share(deserializeState('100513f.8100000.foxes'), 'D'))
  await f.locator('.evaluationBox .problem').waitFor()
  await f.locator('.studyTools > details').last().locator('summary').click()
  await f.getByRole('switch', { name: 'Certified only' }).click()
  await f.locator('.controls .primary').waitFor()
  await f.locator('.evaluationBox .problem').waitFor()
  await f.locator('nav [href="#play"]').click()
  await click('New game', f)
  await click('Two players', f.locator('dialog'))
  await click('Start game', f.locator('dialog'))
  await f.locator('[data-cell=B4]').click()
  await f.locator('[data-cell=B3]').click()
  await f.getByRole('heading', { name: 'Capture required' }).waitFor()
  assert(
    expected.every((x) => /Failed to load resource/.test(x)),
    JSON.stringify(expected),
  )
  out.faultConsole = expected
  await faults.close()
  out.requests = requests
  out.liveAtEnd = p.workers().length
  await ctx.close()
  assert.deepEqual(out.errors, [])
  assert.equal(out.workers, out.closed)
  write('stress', out)
  console.log('Stress passed', out.workers, out.closed, out.probes, out.frames)
})
