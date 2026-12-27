import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import {
  positionKey,
  deserializeState,
  applyMove,
  inspect,
  mirrorState,
  defaultRules,
  count,
  nodes,
} from '../../src/engine/index.ts'
import { board, raw, radix, flip, successor, generate } from '../../src/perf/moves.ts'
import { code, win } from '../../src/exact/schema.ts'
import { convert, action } from '../../src/reference/bridge.ts'
import * as ref from '../../src/reference/engine.ts'
import { choices, defenses, kinds, distance } from '../puzzles/logic.ts'
import { release } from '../release.ts'
const start = performance.now()
const file = 'website/puzzles/catalogue.json'
const bytes = readFileSync('website/assets/d.bin')
const sha = (b) => createHash('sha256').update(b).digest('hex')
assert.equal(sha(bytes), release.sha.table)
assert.equal(release.scope, 'cross33-v1/v1/all/1/1/0/none')
const data = gunzipSync(bytes),
  rows = new Map()
assert.equal(data.length, release.rows * 1064)
for (let i = 0; i < data.length; i += 1064)
  rows.set(data.readDoubleLE(i), data.subarray(i + 8, i + 1064))
const value = (v) =>
  !v
    ? undefined
    : v === 1
      ? { label: 'DRAW', dtm: null }
      : v < 128
        ? { label: 'HEN_WIN', dtm: v - 2 }
        : { label: 'FOX_WIN', dtm: v - 128 }
function lookup(id) {
  const m = flip(id)
  if (m % radix < id % radix) id = m
  return value(rows.get(id % radix)?.[Math.floor(id / radix)])
}
let seed = 738291
function rand() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
function catalogue() {
  const offered = kinds.map(() => 0),
    pool = kinds.map(() => []),
    scratch = [],
    moves = []
  for (const [mask, row] of shuffle([...rows])) {
    for (let h = 0; h < 1056; h++) {
      const r = value(row[h])
      if (!r || r.dtm === 0 || r.dtm > 13) continue
      const id = mask + h * radix,
        side = h % 2 ? 'foxes' : 'hens'
      if (r.label !== 'DRAW' && r.label !== win(side)) continue
      if (generate(id, 'D', moves) || moves.length < 2) continue
      let ok = 0,
        best = 0,
        jumps = 0,
        slower = false,
        attack = true
      for (const m of moves) {
        const next = successor(id, m),
          end = generate(next, 'D', scratch)
        const v = end ? { label: win(end.winner), dtm: 0 } : lookup(next)
        if (!v) {
          ok = -1
          break
        }
        if (v.label !== r.label) continue
        ok++
        if (!nodes[m.path.at(-1)].house) attack = false
        if (v.dtm === null || v.dtm + 1 === r.dtm) best++
        else slower = true
        if (m.captures.length > 1) jumps++
      }
      if (ok <= 0 || !best) continue
      const n = moves.length,
        options = []
      if (r.label === 'DRAW') {
        if (ok < n) options.push(ok === 1 ? 4 : 3)
      } else {
        if (ok < n) {
          options.push(ok === 1 ? 1 : 0)
          if (side === 'hens' && attack) options.push(6)
          if (jumps) options.push(5)
        }
        if (best < n && r.dtm >= 3 && r.dtm <= 7) options.push(r.dtm === 3 ? 2 : 7)
      }
      for (const i of options) {
        const j = ++offered[i] <= 3600 ? pool[i].length : Math.floor(rand() * offered[i])
        if (j >= 3600) continue
        const capture = moves[0].captures.length > 0
        const score =
          Math.log2(n / (distance(kinds[i]) ? best : ok)) +
          (r.dtm || 3) * 0.33 +
          (capture ? 0 : 0.65) +
          jumps * 0.4 +
          (slower ? 1 : 0)
        pool[i][j] = { id, score, d: r.dtm, slower }
      }
    }
  }
  const used = new Set(),
    families = new Map(),
    output = []
  for (const i of [5, 3, 4, 6, 7, 2, 1, 0]) {
    const candidates = shuffle(pool[i])
    const selected = []
    // Limit repeats of a hen formation even when fox placements differ.
    for (const limit of [1, 2, 4, 8]) {
      for (const x of candidates) {
        if (selected.length >= 48) break
        const m = x.id % radix,
          key = Math.min(x.id, flip(x.id))
        if (used.has(key) || (families.get(m) || 0) >= limit) continue
        const s = board(x.id)
        selected.push({ s: positionKey(s), k: kinds[i], d: x.d, score: x.score })
        used.add(key)
        families.set(m, (families.get(m) || 0) + 1)
      }
    }
    console.log(kinds[i], pool[i].length, selected.length)
    output.push(...selected)
  }
  output.sort((a, b) => a.score - b.score || a.s.localeCompare(b.s, 'en'))
  const puzzles = output.map(({ score, ...p }, i) => ({ ...p, g: Math.floor((i * 4) / output.length) }))
  return { version: 1, source: release.sha.table, puzzles: shuffle(puzzles) }
}
if (process.argv.includes('--generate')) writeFileSync(file, JSON.stringify(catalogue()) + '\n')
const cat = JSON.parse(readFileSync(file, 'utf8'))
assert.equal(cat.source, release.sha.table)
assert.equal(cat.version, 1)
const seen = new Set(),
  summary = {
    count: cat.puzzles.length,
    types: {},
    grades: [0, 0, 0, 0],
    side: {},
    material: {},
    distances: {},
    forcedCaptures: 0,
    slowerWins: 0,
    branches: 0,
    replies: 0,
    actions: 0,
    uniqueFormations: 0,
    source: cat.source,
    sha256: sha(readFileSync(file)),
  }
const inc = (x, k) => (x[k] = (x[k] || 0) + 1)
// Separate board-array oracle and independently indexed table reader.
function fact(b) {
  const result = ref.analyze(b, defaultRules).result
  if (result) return { label: win(result.winner), dtm: 0 }
  const encode = (map) => {
    let mask = 0
    const foxes = []
    b.cells.forEach((v, i) => {
      if (v === 'H') mask += 2 ** map[i]
      if (v === 'F') foxes.push(map[i])
    })
    foxes.sort((a, b) => a - b)
    const [a, z] = foxes
    return [mask, z * (z - 1) + 2 * a + Number(b.turn === 'foxes')]
  }
  const a = encode(ref.ids),
    m = encode(ref.reflect)
  const [mask, offset] = a[0] <= m[0] ? a : m
  const v = rows.get(mask)?.[offset]
  assert(v, 'outside source')
  return {
    label: v === 1 ? 'DRAW' : v > 127 ? 'FOX_WIN' : 'HEN_WIN',
    dtm: v === 1 ? null : v > 127 ? v - 128 : v - 2,
  }
}
function verify(s, k, d, reply = false) {
  const b = convert(s),
    root = fact(b)
  assert.deepEqual(root, lookup(raw(s)))
  assert.equal(root.dtm, d)
  const moves = ref.analyze(b, defaultRules).moves
  const keys = moves.map(action).sort()
  assert.deepEqual(
    inspect(s)
      .moves.map((m) => code(m))
      .sort(),
    keys,
  )
  const options = moves.map((move) => {
    const child = ref.replay(b, move),
      state = applyMove(s, move)
    assert.deepEqual(convert(state), child)
    const v = fact(child)
    if (!inspect(state).result) assert.deepEqual(v, lookup(raw(state)))
    summary.actions++
    return { move, state, ...v }
  })
  const target = ['onlySafe', 'saveDraw'].includes(k)
    ? 'DRAW'
    : win(reply ? (s.turn === 'hens' ? 'foxes' : 'hens') : s.turn)
  assert.equal(root.label, target)
  const keep = options.filter((a) => a.label === target)
  const optimal = keep.filter((a) => d === null || a.dtm + 1 === d)
  if (reply) {
    assert.equal(keep.length, moves.length)
    assert.equal(Math.max(...keep.map((a) => a.dtm)), d - 1)
    assert.deepEqual(
      defenses(s, lookup)
        .map((m) => code(m))
        .sort(),
      optimal.map((a) => action(a.move)).sort(),
    )
    summary.replies++
  } else {
    if (target === 'DRAW') {
      assert(!options.some((a) => a.label === win(s.turn)))
    } else assert.equal(Math.min(...keep.map((a) => a.dtm)), d - 1)
    const allowed = distance(k)
      ? optimal
      : k === 'multiPath'
        ? keep.filter((a) => a.move.captures.length >= 2)
        : keep
    if (k === 'onlyWin' || k === 'onlySafe') assert.equal(keep.length, 1)
    if (k === 'henAttack') {
      assert.equal(s.turn, 'hens')
      assert(keep.every((x) => ref.coop.includes(x.move.path.at(-1))))
    }
    assert(allowed.length)
    const choicesNow = choices(s, k, lookup)
    assert.deepEqual(
      choicesNow
        .filter((a) => a.correct)
        .map((a) => code(a.move))
        .sort(),
      allowed.map((a) => action(a.move)).sort(),
    )
    assert.equal(choicesNow.filter((a) => a.preserves).length, keep.length)
    summary.branches++
  }
  if (distance(k) && d > 1) for (const a of optimal) verify(a.state, k, d - 1, !reply)
  return { options, keep, optimal }
}
for (const { s: key, k, d, g } of cat.puzzles) {
  const s = deserializeState(key),
    mirror = mirrorState(s)
  assert.equal(positionKey(s), key)
  assert(kinds.includes(k) && Number.isInteger(g) && g >= 0 && g < 4)
  assert(!seen.has(key) && !seen.has(positionKey(mirror)))
  seen.add(key)
  const { options, keep, optimal } = verify(s, k, d)
  assert(options.length > 1)
  if (distance(k) && keep.length > optimal.length) summary.slowerWins++
  assert((distance(k) ? optimal : keep).length < options.length)
  verify(mirror, k, d)
  inc(summary.side, s.turn)
  inc(summary.material, count(s.hens))
  inc(summary.distances, d ?? 'draw')
  inc(summary.types, k)
  summary.grades[g]++
  if (options[0].move.captures.length) summary.forcedCaptures++
}
summary.uniqueFormations = new Set(cat.puzzles.map((p) => Number(deserializeState(p.s).hens))).size
summary.elapsedMs = Math.round(performance.now() - start)
assert(cat.puzzles.length >= 300)
assert.equal(summary.types.onlySafe, 48)
assert(summary.slowerWins > 0)
const pin = 'website/puzzles/hash.ts',
  expected = "export const catalogueHash = '" + summary.sha256 + "'\n"
if (process.argv.includes('--generate')) writeFileSync(pin, expected)
else assert.equal(readFileSync(pin, 'utf8').trim(), expected.trim())
mkdirSync('website/results/platform', { recursive: true })
writeFileSync('website/results/platform/catalogue.json', JSON.stringify(summary, null, 2))
console.log(summary)
