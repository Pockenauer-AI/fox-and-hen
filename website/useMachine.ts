import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { inspect } from '../src/engine/index.ts'
import { code } from '../src/exact/schema.ts'
import { playRules as rules } from '../src/engine/repetition.ts'
import {
  compatible,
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
      if (active.current) kill()
      const req = { job, id: ++seq.current, hash: fingerprint(job) }
      active.current = req
      set({ ...idle, busy: true })
      function fail() {
        if (active.current !== req) return
        kill()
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
            (d.move &&
              !inspect(job.state, rules(job.variant)).moves.some((m) => code(m) === code(d.move!)))
          )
            return fail()
          if (data.result) clear()
          set({ busy: !data.result, result: d, source: d.source })
          if (data.result) done?.(d)
        }
        w.onerror = fail
        timer.current = setTimeout(fail, 40000 + (job.ms ?? 3000))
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
