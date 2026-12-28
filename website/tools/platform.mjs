import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { run, write, shotsDir } from './run.mjs'
import { server } from '../../rooms/local.mjs'
import {
  deserializeState,
  createInitialState,
  applyMove,
  inspect,
  nodes,
} from '../../src/engine/index.ts'
import { radix, flip } from '../../src/perf/moves.ts'
import { choices, defenses } from '../puzzles/logic.ts'
import { progressKey, daily, decode, streak } from '../puzzles/progress.ts'
const cat = JSON.parse(readFileSync('website/puzzles/catalogue.json')).puzzles
const data = gunzipSync(readFileSync('website/assets/d.bin')),
  rows = new Map()
for (let i = 0; i < data.length; i += 1064)
  rows.set(data.readDoubleLE(i), data.subarray(i + 8, i + 1064))
function lookup(n) {
  const m = flip(n)
  if (m % radix < n % radix) n = m
  const v = rows.get(n % radix)?.[Math.floor(n / radix)]
  return !v
    ? undefined
    : v === 1
      ? { label: 'DRAW', dtm: null }
      : v < 128
        ? { label: 'HEN_WIN', dtm: v - 2 }
        : { label: 'FOX_WIN', dtm: v - 128 }
}
assert.equal(new Set(cat.map((_, i) => daily(20000 + i, cat.length))).size, cat.length)
assert.equal(streak([5, 6, 7], 8), 3)
assert.throws(() => decode('{"version":1,"days":{}}', 384))
const pick = (k, fn = () => true) =>
  cat.findIndex((p) => p.k === k && fn(choices(deserializeState(p.s), k, lookup)))
const button = (p, name) => p.getByRole('button', { name, exact: true })
const click = (p, name) => button(p, name).click()
const text = (p, name) => p.getByText(name, { exact: true }).first().waitFor()
const cell = (p, id) => p.locator('[data-cell=' + 'ABCDEFG'[nodes[id].x] + (nodes[id].y + 1) + ']')
async function play(p, m) {
  for (const i of [m.from, ...m.path]) await cell(p, i).click()
}
async function shot(p, n) {
  await p.evaluate(() => document.fonts.ready)
  await p.mouse.move(0, 0)
  await p.waitForTimeout(140)
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'overflow ' + n)
  await p.screenshot({ path: shotsDir + n + '.png' })
}
const room = await server({ port: 8787 })
process.env.FOX_LOCAL_ROOMS = '1'
try {
  await run(async (b, url) => {
    const report = { browser: b.version(), errors: [], external: [], tests: [] }
    const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' })
    const watch = (p) => {
      p.setDefaultTimeout(16000)
      p.on('pageerror', (e) => report.errors.push(e.message))
      p.on('request', (req) => {
        if (!req.url().startsWith('http://127.0.0.1:')) report.external.push(new URL(req.url()).origin)
      })
    }
    const p = await ctx.newPage()
    watch(p)
    const progress = () => p.evaluate((key) => JSON.parse(localStorage.getItem(key)), progressKey)
    await p.addInitScript(() => localStorage.setItem('fox-hen.save.v1', 'yes'))
    await p.goto(url)
    assert(
      !(await p.evaluate(() =>
        performance
          .getEntriesByType('resource')
          .some((x) => /catalogue-|Puzzles-|Online-/.test(x.name)),
      )),
    )
    async function puzzle(i) {
      assert(i >= 0)
      await p.clock.setFixedTime(new Date((20819 + i) * 86400000 + 1000))
      const start = performance.now()
      if (p.url().includes('#puzzles')) await p.reload()
      else await p.locator('[href="#puzzles"]').click()
      await button(p, 'Show solution').waitFor()
      assert((await p.locator('.eyebrow').first().innerText()).includes('#' + (i + 1)))
      return performance.now() - start
    }
    const idx = pick('winIn', (arr) => arr.some((a) => a.preserves && !a.correct))
    report.puzzleLoadMs = await puzzle(idx)
    await shot(p, 'puzzles')
    const root = deserializeState(cat[idx].s),
      opts = choices(root, 'winIn', lookup)
    const slower = opts.find((a) => a.preserves && !a.correct)
    await play(p, slower.move)
    await p.getByText(/Still winning/).waitFor()
    const a = opts.find((x) => x.correct)
    const began = performance.now()
    await play(p, a.move)
    await p.getByText(/Correct so far/).waitFor()
    report.moveAndReplyMs = performance.now() - began
    const next = applyMove(a.child, defenses(a.child, lookup)[0])
    const response = choices(next, 'winIn', lookup).find((x) => x.correct)
    const began2 = performance.now()
    await play(p, response.move)
    await text(p, 'Solved')
    report.finalMoveMs = performance.now() - began2
    assert((await progress()).solved.includes(idx))
    await p.reload()
    await text(p, 'Solved')
    const multi = pick('multiPath')
    await puzzle(multi)
    const m = choices(deserializeState(cat[multi].s), 'multiPath', lookup).find((a) => a.correct).move
    await cell(p, m.from).click()
    await cell(p, m.path[0]).click()
    assert(!(await progress()).solved.includes(multi))
    for (const step of m.path.slice(1)) await cell(p, step).click()
    await text(p, 'Solved')
    await puzzle(pick('onlySafe'))
    const before = performance.now()
    await button(p, 'Hint').focus()
    await p.keyboard.press('Enter')
    await p.getByText(/Start with the piece/).waitFor()
    report.hintMs = performance.now() - before
    await click(p, 'Show solution')
    await p.locator('.puzzleFeedback li').first().waitFor()
    assert((await progress()).reveals.includes(pick('onlySafe')))
    await click(p, 'Restart')
    await p.locator('.filters select').first().selectOption('onlyWin')
    await p.getByRole('button', { name: /Random puzzle/ }).click()
    await text(p, 'Only winning move')
    await click(p, 'Reset puzzle progress')
    await click(p, 'Delete')
    assert.equal((await progress()).solved.length, 0)
    await p.setViewportSize({ width: 360, height: 800 })
    await p.locator('.utilities button').click()
    await shot(p, 'puzzles-de')
    await p.locator('.utilities button').click()
    await p.setViewportSize({ width: 1366, height: 900 })
    report.tests.push(
      'lazy',
      'utc',
      'distance',
      'multi',
      'hint',
      'solution',
      'filter',
      'progress',
      'reset',
    )
    const bad = await b.newPage()
    watch(bad)
    await bad.addInitScript(() => {
      localStorage.setItem('fox-hen.save.v1', 'yes')
      localStorage.setItem('fox-hen.puzzles.v1', 'bad')
      Storage.prototype.setItem = () => {
        throw Error('quota')
      }
    })
    await bad.goto(url + '#puzzles')
    await click(bad, 'Hint')
    await bad.getByText(/Start with the piece/).waitFor()
    await bad.route('**/catalogue-*.json', (r) => r.fulfill({ body: '{}' }))
    await bad.reload()
    await bad
      .getByText(/could not be verified/)
      .first()
      .waitFor()
    await bad.close()
    report.tests.push('storage errors', 'evidence failure')
    await p.clock.setFixedTime(new Date())
    await p.goto(url + '#play')
    await click(p, 'New game')
    await click(p, 'Play online')
    await click(p, 'Hens')
    await click(p, 'Create private room')
    await text(p, 'Waiting for a friend')
    await ctx.grantPermissions(['clipboard-write', 'clipboard-read'])
    await click(p, 'Copy')
    await text(p, 'Copied')
    const link = await p.locator('input[readonly]').inputValue()
    const id = link.split('room=')[1]
    assert.equal(await p.evaluate(() => navigator.clipboard.readText()), link)
    assert.match(id, /^[A-Z2-9]{20}$/)
    assert.equal(link, url + '#online?room=' + id)
    const guest = await b.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      reducedMotion: 'reduce',
    })
    const q = await guest.newPage()
    watch(q)
    await q.goto(link)
    await button(q, 'Check invitation').tap()
    await click(q, 'Join as Foxes')
    await text(p, 'Your turn')
    await text(q, 'Opponent’s turn')
    const third = await b.newPage()
    watch(third)
    await third.goto(link)
    await click(third, 'Check invitation')
    await text(third, 'Both seats are taken.')
    await third.close()
    let s = createInitialState()
    for (const page of [p, q]) {
      const m = inspect(s).moves[0]
      await play(page, m)
      s = applyMove(s, m)
      await text(page, 'Opponent’s turn')
    }
    await text(p, 'Your turn')
    await shot(p, 'online')
    await q.reload()
    await text(q, 'Opponent’s turn')
    await q.locator('.utilities button').click()
    await shot(q, 'online-de')
    await q.locator('.utilities button').click()
    await guest.setOffline(true)
    await text(p, 'Opponent disconnected')
    await guest.setOffline(false)
    await text(q, 'Connected')
    await click(p, 'Offer draw')
    await click(q, 'Accept')
    for (const page of [p, q]) {
      await page.getByRole('dialog').getByText('Draw by agreement', { exact: true }).waitFor()
      await page.keyboard.press('Escape')
    }
    await text(p, 'Draw by agreement')
    await p.getByRole('checkbox').check()
    await click(p, 'Request rematch')
    await click(q, 'Accept')
    await text(q, 'Your turn')
    await click(q, 'Resign')
    await click(q.getByRole('dialog'), 'Resign')
    for (const page of [p, q]) {
      await page.getByRole('dialog').getByText('Foxes win!', { exact: true }).waitFor()
      await page.keyboard.press('Escape')
    }
    await text(p, 'Foxes win!')
    await click(p, 'Analyze')
    await p.locator('.study').waitFor()
    await q.goto(url + '#online')
    await click(q, 'Create private room')
    await text(q, 'Waiting for a friend')
    const code = await q.locator('.roomCode').innerText()
    await p.goto(url + '#online')
    await p.locator('main input').fill(code)
    await click(p, 'Check invitation')
    await p.getByRole('button', { name: /Join as/ }).click()
    await text(p, 'Connected')
    await click(p, 'Leave room')
    await click(p.getByRole('dialog'), 'Leave room')
    await button(p, 'New game').waitFor()
    report.tests.push(
      'create',
      'invite',
      'full',
      'sync',
      'refresh',
      'offline',
      'rejoin',
      'draw',
      'swap',
      'resign',
      'analysis',
      'manual code',
      'leave',
    )
    await ctx.close()
    await guest.close()
    write('platform', report)
    console.log(report)
    assert.deepEqual(report.errors, [])
    assert.deepEqual(report.external, [])
  })
} finally {
  await room.dispose()
}
