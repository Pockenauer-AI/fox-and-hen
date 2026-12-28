import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { server } from '../../rooms/local.mjs'
import WebSocket from '../../rooms/node_modules/ws/wrapper.mjs'
import { defaultRules, positionKey, createInitialState, applyMove } from '../../src/engine/index.ts'
import { action, convert } from '../../src/reference/bridge.ts'
import * as ref from '../../src/reference/engine.ts'
import { validCode } from '../../rooms/game.ts'
const start = performance.now(),
  origin = 'http://127.0.0.1:8000'
const keys = Array.from({ length: 3 }, () => randomBytes(32).toString('hex'))
const persist = mkdtempSync(join(tmpdir(), 'fox-sqlite-'))
let runtime,
  id,
  rev = 1,
  match = 1,
  clients = []
const report = { rejected: 0, replays: 0, turns: 0, mandatory: 0, multi: 0 }
async function post(data, expect = 200, from = origin) {
  const response = await fetch(runtime.endpoint + '/rooms', {
    method: 'POST',
    headers: { Origin: from, 'Content-Type': 'application/json' },
    body: JSON.stringify({ v: 1, ...data }),
  })
  assert.equal(response.status, expect)
  if (expect !== 200) report.rejected++
  const text = await response.text()
  for (const key of keys) assert(!text.includes(key))
  return JSON.parse(text)
}
function socket(seat, from = origin) {
  return new WebSocket(
    runtime.endpoint.replace('http:', 'ws:') + '/socket',
    ['fox-v1', 'r.' + id, 's.' + keys[seat]],
    { origin: from },
  )
}
async function connect(i) {
  const ws = socket(i),
    queue = []
  ws.on('message', (raw) => {
    const s = raw.toString()
    if (keys.some((k) => s.includes(k)) || s.includes('"keys"')) throw Error('Secret in snapshot')
    queue.push(JSON.parse(s))
  })
  clients[i] = { ws, queue }
  await once(ws, 'open')
  assert.equal(ws.protocol, 'fox-v1')
  return take(i, (s) => s.rev === rev)
}
async function take(i, fn) {
  const { queue, ws } = clients[i],
    end = Date.now() + 4500
  while (Date.now() < end) {
    while (queue.length) {
      const p = queue.shift()
      if (fn(p)) return p
    }
    if (ws.readyState === 3) break
    await new Promise((r) => setTimeout(r, 5))
  }
  throw Error(
    'Missing reply for seat ' + i + ' at ' + rev + ' match ' + match + ' socket ' + ws.readyState,
  )
}
function send(i, op, extra = {}) {
  clients[i].ws.send(JSON.stringify({ v: 1, id, rev, match, op, ...extra }))
}
async function reject(i, op, extra = {}) {
  send(i, op, extra)
  await take(i, (x) => x.rejected && x.rev === rev)
  report.rejected++
}
async function commit(i, op, extra = {}) {
  send(i, op, extra)
  return sync()
}
async function sync() {
  rev++
  const [a, b] = await Promise.all([0, 1].map((i) => take(i, (s) => s.rev === rev && !s.rejected)))
  assert.equal(a.seat, 0)
  assert.equal(b.seat, 1)
  assert.equal(a.connected, true)
  assert.deepEqual({ ...a, seat: 1 }, b)
  return a
}
function replay(s) {
  let b = ref.opening(defaultRules),
    g = createInitialState()
  for (const token of s.moves) {
    const m = ref.analyze(b, defaultRules).moves.find((x) => action(x) === token)
    assert(m)
    b = ref.apply(b, m, defaultRules)
    g = applyMove(g, m)
    assert.deepEqual(convert(g).cells, b.cells)
  }
  assert.equal(s.position, positionKey(g))
  if (!['agreement', 'resign'].includes(s.result?.reason))
    assert.deepEqual(ref.analyze(b, defaultRules).result, s.result)
  report.replays++
}
async function disconnect() {
  for (const { ws } of clients)
    if (ws.readyState === 1) {
      const close = once(ws, 'close')
      ws.close()
      await close
    }
  await runtime.dispose()
}
let seed = 112
function line() {
  for (let n = 0; n < 100; n++) {
    const a = []
    let b = ref.opening(defaultRules)
    for (let j = 0; j < 90; j++) {
      const { moves, result } = ref.analyze(b, defaultRules)
      if (result) {
        if (a.some((m) => m.path.length > 1)) return a
        break
      }
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const m = moves[seed % moves.length]
      a.push(m)
      b = ref.apply(b, m, defaultRules)
    }
  }
  throw Error('No multi-capture fixture')
}
try {
  runtime = await server({ persist })
  const make = { op: 'create', side: 'hens', key: keys[0] }
  await post(make, 403, 'https://example.invalid')
  await post({ ...make, padding: 'a'.repeat(800) }, 400)
  await post({ ...make, side: 'other' }, 400)
  const created = await post(make)
  id = created.id
  assert(validCode(id))
  assert.equal((await post({ op: 'check', id })).side, 'foxes')
  await post({ op: 'join', id, key: keys[1] })
  await post({ op: 'join', id, key: keys[2] }, 409)
  for (const cfg of [[2], [0, 'https://example.invalid']]) {
    const ws = socket(...cfg)
    await new Promise((ok, no) => {
      ws.once('error', ok)
      ws.once('open', () => no(Error('unauthorized')))
    })
    report.rejected++
  }
  const first = await connect(0)
  assert.equal(first.host, 'hens')
  await connect(1)
  await reject(1, 'MOVE', { move: '12>2|' })
  await reject(0, 'MOVE', { move: '13>2|' })
  await reject(0, 'WIN', { winner: 'hens' })
  const sample = line()
  const token = action(sample[0])
  await reject(0, 'MOVE', { move: token, position: 'fake' })
  send(0, 'MOVE', { move: token })
  send(0, 'MOVE', { move: token })
  let s = await sync()
  await take(0, (s) => s.rejected)
  report.rejected++
  assert.deepEqual(s.moves, [token])
  await reject(1, 'RESIGN', { rev: 0 })
  send(0, 'OFFER')
  send(1, 'OFFER')
  s = await sync()
  await take(1 - s.offer, (q) => q.rejected)
  report.rejected++
  await reject(s.offer, 'ACCEPT')
  await commit(1 - s.offer, 'DECLINE')
  await disconnect()
  runtime = await server({ persist })
  assert.deepEqual((await connect(0)).moves, [token])
  await connect(1)
  report.restart = true
  for (const [j, m] of sample.entries()) {
    if (!j) continue
    if (j % 14 === 0) {
      for (let i = 0; i < 2; i++) {
        const old = clients[i].ws
        const closed = once(old, 'close')
        old.close()
        await closed
        await connect(i)
      }
      report.rejoined = true
    }
    if (m.captures.length) {
      report.mandatory++
      await reject(j % 2, 'MOVE', { move: m.from + '>' + m.path[0] + '|' })
      if (m.path.length > 1) {
        report.multi++
        await reject(j % 2, 'MOVE', { move: m.from + '>' + m.path[0] + '|' + m.captures[0] })
        await reject(j % 2, 'MOVE', { move: action({ ...m, captures: [...m.captures].reverse() }) })
      }
    }
    s = await commit(j % 2, 'MOVE', { move: action(m) })
  }
  assert(s.result)
  report.turns = sample.length
  report.terminal = s.result
  replay(s)
  await reject(0, 'MOVE', { move: token })
  await commit(1, 'REMATCH', { swap: true })
  await reject(1, 'AGAIN')
  s = await commit(0, 'AGAIN')
  match++
  assert.equal(s.match, match)
  assert.equal(s.host, 'foxes')
  await reject(1, 'MOVE', { move: token, match: 1 })
  await commit(1, 'MOVE', { move: token })
  await commit(1, 'OFFER')
  s = await commit(0, 'ACCEPT')
  assert.equal(s.result.reason, 'agreement')
  replay(s)
  await commit(0, 'REMATCH', { swap: false })
  await commit(1, 'AGAIN')
  match++
  s = await commit(0, 'RESIGN')
  assert.deepEqual(s.result, { winner: 'hens', reason: 'resign' })
  replay(s)
  await commit(0, 'REMATCH', { swap: true })
  await commit(1, 'AGAIN')
  match++
  assert.equal(s.variant, 'R')
  const loop = ['6>7|', '3>0|', '7>6|', '0>3|']
  for (const [i, move] of ['13>6|', '8>3|', ...loop, ...loop].entries()) {
    s = await commit(i % 2, 'MOVE', { move })
    if (i === 5) {
      await disconnect()
      runtime = await server({ persist })
      await connect(0)
      await connect(1)
    }
    assert.equal('visits' in s, false)
    if (i < 9) assert.equal(s.result, null)
  }
  assert.deepEqual(s.result, { winner: 'draw', reason: 'threefold' })
  await reject(0, 'MOVE', { move: '6>7|' })
  report.threefoldAfterRestore = true
  for (const [i, p, c] of [
    [0, 'a'.repeat(513), 1009],
    [1, '{', 1008],
  ]) {
    const ws = clients[i].ws,
      closed = once(ws, 'close')
    ws.send(p)
    assert.equal((await closed)[0], c)
    report.rejected++
  }
  await disconnect()
  runtime = await server({ expiry: true })
  const short = await post(make)
  id = short.id
  rev = 0
  await connect(0)
  const close = once(clients[0].ws, 'close')
  assert.equal(
    (
      await Promise.race([
        close,
        new Promise((_, no) => setTimeout(() => no(Error('Alarm timeout')), 30000).unref()),
      ])
    )[0],
    4001,
  )
  await post({ op: 'check', id }, 410)
  report.expired = true
  // A rate-limit window may have rolled over while the alarm was pending.
  await disconnect()
  runtime = await server()
  const left = 60_000 - (Date.now() % 60_000)
  if (left < 5000) await new Promise((resolve) => setTimeout(resolve, left + 50))
  const minute = Math.floor(Date.now() / 60_000)
  for (let i = 0; i < 6; i++) await post({ ...make, side: 'random' })
  assert.equal(Math.floor(Date.now() / 60_000), minute)
  await post(make, 429)
  report.elapsedMs = Math.round(performance.now() - start)
  mkdirSync('website/results/platform', { recursive: true })
  writeFileSync('website/results/platform/rooms.json', JSON.stringify(report, null, 2))
  console.log(report)
} finally {
  await runtime?.dispose()
}
