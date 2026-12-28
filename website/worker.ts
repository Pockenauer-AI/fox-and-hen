import { win } from '../src/exact/schema.ts'
import { decide } from './engine.ts'
import { fingerprint, type Request, type Response } from './protocol.ts'

self.onmessage = async ({ data: { id, hash, job } }: MessageEvent<Request>) => {
  const send = (parts: Partial<Response>) => self.postMessage({ id, hash, ...parts })
  try {
    if (hash !== fingerprint(job)) throw Error('Stale request')
    let result = await decide(
      job,
      (source) => send({ source }),
      job.kind === 'move' || job.kind === 'control' || job.kind === 'hint'
        ? undefined
        : (partial) => send({ partial }),
    )
    // A stalled pack can hide a winning successor. Retry just the evidence
    // path once, retaining the played search if the retry supplies no win.
    if (
      job.kind === 'move' &&
      job.style === 'aggressive' &&
      job.level === 'master' &&
      job.engine !== 'certified' &&
      result.source === 'networkFailed' &&
      result.outcome !== win(job.state.turn)
    ) {
      const proof = await decide(
        { ...job, kind: 'control', engine: 'certified', book: false },
        (source) => send({ source }),
      )
      if (
        proof.move &&
        proof.outcome === win(job.state.turn) &&
        (proof.assurance === 'exact' || proof.assurance === 'winning')
      )
        result = { ...proof, elapsed: result.elapsed + proof.elapsed }
    }
    send({ result })
  } catch (e) {
    console.error(e)
    send({ error: true })
  }
}
