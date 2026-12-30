import { count, inspect } from '../src/engine/index.ts'
import { descend, playRules } from '../src/engine/repetition.ts'
import { evidence } from './evidence.ts'
import { decide } from './engine.ts'
import { clocks, extraReserve, fingerprint, type Request, type Response } from './protocol.ts'

self.onmessage = async ({ data: { id, hash, job, deadline } }: MessageEvent<Request>) => {
  const master = job.kind === 'move' && job.level === 'master'
  const entered = performance.now()
  const end = Math.min((deadline ?? Infinity) - performance.timeOrigin, entered + clocks.master)
  const until = master
    ? end - 115 - extraReserve(job.state, clocks.master - (end - entered))
    : Infinity
  const send = (parts: Partial<Response>) => self.postMessage({ id, hash, ...parts })
  let live = true
  try {
    if (hash !== fingerprint(job)) throw Error('Stale request')
    const result = await decide(
      job,
      (source) => { if (live) send({ source }) },
      (!master && job.kind === 'move') || job.kind === 'control' || job.kind === 'hint'
        ? undefined
        : (partial) => send({ partial }),
      until,
    )
    send({ result })
    live = false
    // During the human turn, warm the verified rows needed for possible
    // replies. No worker creation on idle boards or during analysis.
    if (deadline && master && result.move && !result.limited && (job.variant === 'D' || job.variant === 'R')) {
      const next = descend(job.state, result.move)
      if (count(next.hens) <= 13 && (next.hens & 7n) === 7n) {
        const replies = inspect(next, playRules(job.variant)).moves
        if (replies.length)
          void evidence(true, () => {}, [next, ...replies.map((m) => descend(next, m))])
      }
    }
  } catch (e) {
    if (live) {
      console.error(e)
      send({ error: true })
    }
  } finally {
    live = false
  }
}
