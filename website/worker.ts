import { decide } from './engine.ts'
import { fingerprint, type Request, type Response } from './protocol.ts'

self.onmessage = async ({ data: { id, hash, job } }: MessageEvent<Request>) => {
  const send = (parts: Partial<Response>) => self.postMessage({ id, hash, ...parts })
  try {
    if (hash !== fingerprint(job)) throw Error('Stale request')
    const result = await decide(
      job,
      (source) => send({ source }),
      job.kind === 'move' || job.kind === 'control' || job.kind === 'hint'
        ? undefined
        : (partial) => send({ partial }),
    )
    send({ result })
  } catch (e) {
    console.error(e)
    send({ error: true })
  }
}
