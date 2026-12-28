import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Badge } from '../src/ui/Art.tsx'
import type { Side } from '../src/engine/index.ts'
import type { Finish } from '../rooms/game.ts'
import { useText, type Word } from './language.ts'
import { Modal } from './common.tsx'

export function reason(end: NonNullable<Finish>): Word {
  if (end.reason === 'resign') return end.winner === 'hens' ? 'resignFoxes' : 'resignHens'
  if (end.reason === 'agreement') return 'agreeDraw'
  return end.reason === 'threefold' ? 'repeatReason' : end.reason
}

// Observe the live match, never a replay cursor. An already finished game on
// mount (reload or reconnect) retains its inline summary without interrupting.
export function Result({
  end,
  human,
  previouslyFinished,
  children,
}: {
  end: Finish
  human?: Side
  previouslyFinished?: boolean
  children: (close: () => void) => ReactNode
}) {
  const t = useText()
  const seen = useRef(!!end || !!previouslyFinished)
  const [open, set] = useState(false)
  const close = () => set(false)
  useLayoutEffect(() => {
    if (!end) set(false)
    else if (!seen.current) {
      seen.current = true
      set(true)
    }
  }, [!!end])
  if (!open || !end) return null
  const title: Word =
    end.winner === 'draw'
      ? end.reason === 'threefold'
        ? 'draw'
        : 'drawExclamation'
      : human
        ? end.winner === human
          ? 'youWin'
          : 'youLose'
        : end.winner === 'hens'
          ? 'henWin'
          : 'foxWin'
  return (
    <Modal title={t(title)} close={close}>
      <div className="finish">
        <div className="finish-medallion" aria-hidden="true">
          {end.winner !== 'foxes' && <Badge side="hens" size={66} />}
          {end.winner !== 'hens' && <Badge side="foxes" size={66} />}
        </div>
        <p>{t(reason(end))}</p>
        <div className="finish-actions">{children(close)}</div>
      </div>
    </Modal>
  )
}
