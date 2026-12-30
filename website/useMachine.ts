import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { inspect } from '../src/engine/index.ts'
import { code } from '../src/exact/schema.ts'
import { playRules as rules } from '../src/engine/repetition.ts'
import {
  compatible,
  clocks,
  emergencyMove,
  extraReserve,
  now,
  fingerprint,
  type Decision,
  type Request,
  type Job,
  type Response,
  type SourceState,
} from './protocol.ts'
type State = { busy: boolean; error?: boolean; result?: Decision; source: SourceState }
const idle: State = { busy: false, source: 'notRequested' }
export function useMachine() {
  const [state, set] = useState<State>(idle)
  const worker = useRef<Worker | undefined>(undefined),
    seq = useRef(0),
    active = useRef<Request | undefined>(undefined)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const clear = useCallback(() => {
    clearTimeout(timer.current)
    active.current = undefined
    if (worker.current) {
      worker.current.onmessage = null
      worker.current.onerror = null
    }
  }, [])
  const kill = useCallback(() => {
    clear()
    worker.current?.terminate()
    worker.current = undefined
  }, [clear])
  useLayoutEffect(() => kill, [kill])
  const stop = useCallback(
    (keep = false) => {
      if (active.current) kill()
      set((s) => (keep ? { ...s, busy: false, source: s.result?.source ?? 'notRequested' } : idle))
    },
    [kill],
  )
  const run = useCallback(
    (job: Job, done?: (d: Decision) => void) => {
      const start = now()
      if (active.current) kill()
      const timed = job.kind === 'move' && job.level === 'master'
      const deadline = timed ? start + clocks.master : undefined
      const legal = timed ? inspect(job.state, rules(job.variant)).moves : []
      const fallback = emergencyMove(job.state, job.variant, legal)
      const req = { job, id: ++seq.current, hash: fingerprint(job), deadline }
      let completed: Decision | undefined
      active.current = req
      set({ ...idle, busy: true })
      function fail() {
        if (active.current !== req) return
        kill()
        if (fallback) {
          const d: Decision = {
            ...(completed ?? {
              move: fallback, lines: [], pv: [fallback], assurance: 'fallback',
              engine: 'rules', depth: 0, visits: 0, hits: 0, source: 'notRequested',
            }),
            limited: true,
            elapsed: now() - start,
          }
          set({ busy: false, result: d, source: d.source })
          done?.(d)
          return
        }
        set((s) => ({ ...s, busy: false, error: true, source: s.result?.source ?? 'networkFailed' }))
      }
      try {
        const w = (worker.current ??= new Worker(new URL('./worker.ts', import.meta.url), {
          type: 'module',
        }))
        w.onmessage = ({ data }: MessageEvent<Response>) => {
          if (active.current !== req || !compatible(data, req)) return
          if (data.error) return fail()
          if (data.source) {
            set((s) => ({ ...s, source: data.source! }))
            return
          }
          const d = data.partial ?? data.result
          if (
            !d ||
            (fallback && !d.move) ||
            (d.move && !(timed ? legal : inspect(job.state, rules(job.variant)).moves)
              .some((m) => code(m) === code(d.move!)))
          )
            return fail()
          if (timed && data.partial) {
            completed = d
            return
          }
          if (data.result) clear()
          set({ busy: !data.result, result: d, source: d.source })
          if (data.result) done?.(d)
        }
        w.onerror = fail
        const margin = timed ? 48 + extraReserve(job.state, now() - start) : 0
        timer.current = setTimeout(fail,
          deadline === undefined ? 40000 + (job.ms ?? 3000) : Math.max(0, deadline - now() - margin),
        )
        w.postMessage(req)
      } catch {
        fail()
      }
      return () => {
        if (active.current === req) stop()
      }
    },
    [kill, clear, stop],
  )
  return { ...state, run, stop }
}
