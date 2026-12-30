import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  applyMove, createInitialState, deserializeState, inspect, positionKey, serializeState, type GameState, type Move,
} from '../src/engine/index.ts'
import { descend, placement, repetition as R } from '../src/engine/repetition.ts'
import { generate, raw } from '../src/perf/moves.ts'
import { code } from '../src/exact/schema.ts'
import { convert } from '../src/reference/bridge.ts'
import { analyze, apply, identity } from '../src/reference/engine.ts'
import { prior, instantiate } from './portable.ts'
import { certify } from './certificate.ts'
import { headers, responseHeaders } from './hosting.ts'

const fresh = (p: string) => deserializeState(p + '|' + p + ':1')
const bytes = () => Uint8Array.from(readFileSync('website/assets/cross33.wasm')).buffer
const limits = () => ({until:performance.now()+1400, verifyUntil:performance.now()+1700, depth:9, nodes:320000})
function order(s: GameState) {
  const a: Move[] = []
  generate(raw(placement(s)), 'D', a)
  const b = analyze(convert(s), R).moves
  expect(a.map(m => code(m)).sort()).toEqual(b.map(m => code(m)).sort())
  return a
}
describe('Portable Master search', () => {
  it('applies the WebAssembly permission only to the dedicated worker', () => {
    const source = headers({rooms:'', analytics:'', github:false})
    for (const url of ['/', '/index.html', '/assets/index-xyz.js', '/assets/cross33-xyz.wasm', '/assets/worker-xyz.js']) {
      const fields = responseHeaders(source, url)
      const csp = fields.get('content-security-policy')!
      expect(csp.includes("'wasm-unsafe-eval'")).toBe(url === '/assets/worker-xyz.js')
      expect(csp).not.toContain("'unsafe-eval'")
      expect(csp).not.toContain(',')
      expect(fields.get('x-content-type-options')).toBe('nosniff')
    }
  })
  it('rejects truncated or altered code before compilation', async () => {
    const bad = bytes()
    new Uint8Array(bad)[987] ^= 1
    await expect(instantiate(bad)).rejects.toThrow()
    await expect(instantiate(bad.slice(0, -1))).rejects.toThrow()
  })
  it('publishes complete legal iterations and stops on an expired clock', async () => {
    const kernel = await instantiate(bytes())
    const root = createInitialState(R)
    const legal = inspect(root, R).moves
    const reports: number[] = []
    const answer = kernel.search(root, legal, {
      ...limits(), nodes:12000, progress: v => {
        expect(v.lines.map(a => code(a.move)).sort()).toEqual(legal.map(m => code(m)).sort())
        reports.push(v.depth)
      },
    })!
    expect(reports.at(-1)).toBe(answer.depth)
    expect(reports).toEqual(reports.map((_, i) => i+1))
    expect(answer.visits).toBeLessThanOrEqual(12000)
    expect(kernel.search(root, legal, {...limits(), until:0})).toBeUndefined()
    expect(() => kernel.search(root, legal.slice(1), limits())).toThrow()
    expect(kernel.bytes()).toBeLessThan(12 * 2 ** 20)
  })
  it('retains the complete ordered paths of a 748-action turn', async () => {
    const kernel = await instantiate(bytes())
    const s = fresh('133a5e2ba.804.foxes')
    const legal = inspect(s, R).moves
    expect(legal).toHaveLength(748)
    const q = kernel.search(s, legal, {...limits(), depth:1})!
    expect(q.lines.map(x=>code(x.move)).sort()).toEqual(legal.map(m => code(m)).sort())
    expect(analyze(apply(convert(s), q.move, R), R).result?.winner).toBe('foxes')
  })
  it('replays a shorter capture strategy and recalls only the full compatible history', async () => {
    const kernel = await instantiate(bytes())
    for (const [k, move, d] of [
      ['3433f.2400.foxes','13>15|14',3],
      ['8a01307.4000400.foxes','10>4|',3],
      ['a1a13f.400080.foxes','7>9|8',7],
    ] as const) {
      const s = fresh(k)
      const legal = inspect(s, R).moves
      const before = serializeState(s)
      const p = kernel.prove(s, legal, limits())!
      expect([code(p.move), p.upper]).toEqual([move, d])
      expect(kernel.recall(s, legal)?.upper).toBe(d)
      expect(kernel.recall(placement(s), legal)).toBeUndefined()
      const key = positionKey(descend(s, p.move))
      const hostile = { ...s, visits:{...s.visits, [key]:2} }
      expect(prior(hostile)).toHaveLength(2)
      expect(kernel.recall(hostile, legal)).toBeUndefined()
      const c = kernel.prove(hostile, legal, {...limits(), depth:d})
      expect(c && code(c.move)).not.toBe(move)
      expect(serializeState(s)).toBe(before)
    }
  })
  it('keeps the quiet seven-ply conversion ready after every defense', async () => {
    const kernel = await instantiate(bytes())
    const s = deserializeState(
      '10c141842.10000020.foxes|10c141841.10000020.hens:1|10c141841.20000020.foxes:1|10c141842.10000020.foxes:1',
    )
    const moves = order(s)
    const z = kernel.prove(s, moves, limits())!
    expect([code(z.move), z.upper]).toEqual(['5>10|', 7])
    let responses = 0, leaves = 0
    const follow = (b: GameState, ceiling: number): void => {
      const { result, moves } = analyze(convert(b), R)
      if (result) {
        expect(result.winner).toBe('foxes')
        leaves++
        return
      }
      expect(ceiling).toBeGreaterThan(0)
      if (b.turn === 'foxes') {
        const keep = kernel.recall(b, moves)!
        expect(keep.upper).toBeLessThanOrEqual(ceiling)
        follow(descend(b, keep.move), keep.upper - 1)
      } else {
        responses += moves.length
        for (const move of moves) follow(descend(b, move), ceiling - 1)
      }
    }
    follow(s, 7)
    expect(responses).toBe(1500)
    expect(leaves).toBe(1390)
    expect(kernel.certificateBytes()).toBeLessThan(80000)
    expect(kernel.recall(fresh(positionKey(s)), moves)).toBeUndefined()
    expect(kernel.recall(placement(s), moves)).toBeUndefined()
  })
  it('keeps quiet nine-ply wins through every legal defense and full physical history', async () => {
    // Each first move is a step. Require a complete certificate without a
    // table lookup. Replay every defense against the cell-array engine.
    for (const [state, expected, defenses, terminals] of [
      ['43002b6.20400000.foxes|43002b6.20400000.foxes:1|43004b6.20400000.hens:1', '22>15|', 175, 162],
      ['4000ac4e.81000000.foxes|4000ac4e.81000000.foxes:1|4000ac8e.81000000.hens:1', '24>17|', 149, 137],
      ['823e6.40400000.foxes|823e6.40400000.foxes:1|86366.40400000.hens:1', '22>15|', 41, 37],
    ] as const) {
      const kernel = await instantiate(bytes())
      const root = deserializeState(state)
      const proof = kernel.prove(root, order(root), { ...limits(), nodes: 290000 })!
      expect([code(proof.move), proof.upper]).toEqual([expected, 9])
      let responses = 0, leaves = 0, longest = 0
      function replay(s: GameState, other: ReturnType<typeof convert>, ply: number, left: number) {
        expect(identity(convert(s))).toEqual(identity(other))
        const { moves, result } = analyze(other, R)
        if (result) {
          expect(result.winner).toBe('foxes')
          longest = Math.max(longest, ply)
          leaves++
          return
        }
        expect(left).toBeGreaterThan(0)
        function visit(m: Move, n: number) {
          replay(applyMove(s, m, R), apply(other, m, R), ply + 1, n)
        }
        if (s.turn === 'foxes') {
          const next = kernel.recall(s, moves)!
          expect(next.upper).toBeLessThanOrEqual(left)
          visit(next.move, next.upper - 1)
        } else {
          responses += moves.length
          for (const m of moves) visit(m, left - 1)
        }
      }
      replay(root, convert(root), 0, proof.upper)
      expect([responses, leaves, longest]).toEqual([defenses, terminals, 9])
    }
  })
  it('refuses incomplete coverage, a missing defense, a wrong root and a third visit', () => {
    const s = fresh('3433f.2400.foxes'), a = order(s)
    const index = a.findIndex(m => code(m) === '13>15|14')
    const move = a[index], child = descend(s, move), reply = order(child)
    const data = [index, 0x80000000 + reply.length]
    for (const m of reply) {
      const b = descend(child,m)
      const i = order(b).findIndex(x => analyze(apply(convert(b), x, R), R).result?.winner === 'foxes')
      expect(i).toBeGreaterThanOrEqual(0)
      data.push(i,0xffffffff)
    }
    const proof = Uint32Array.from(data), p = {move,upper:3,proof}
    expect(certify(s,p,Infinity).defenses).toBe(2)
    for (const tape of [proof.slice(0,-1), Uint32Array.from([...data,0]), Uint32Array.from(data.map((v,i)=>i===1?v-1:v))]) {
      expect(() => certify(s,{...p,proof:tape},Infinity)).toThrow()
    }
    expect(() => certify(s,{...p,move:a.find(x=>x!==move)!},Infinity)).toThrow()
    expect(() => certify(s,p,0)).toThrow()
    const blocked = {...s, visits:{...s.visits,[positionKey(child)]:2}}
    expect(() => certify(blocked,p,Infinity)).toThrow()
  })
})
