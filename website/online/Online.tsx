import { useEffect, useState, useRef, useMemo } from 'react'
import { positionKey, type Side } from '../../src/engine/index.ts'
import { code } from '../../src/exact/schema.ts'
import { validCode, side, opposite, type Op, type Snapshot } from '../../rooms/game.ts'
import { useText, type Word } from '../language.ts'
import { roomHost } from '../services.ts'
import { Result } from '../Result.tsx'
import { Surface, Copy, notation, Modal } from '../common.tsx'
import { unpack, at, initial, pack, type Match, type Preferences } from '../session.ts'
import { prefix, clean, pretty, invite, tickets, store, freshKey, type Ticket } from './seat.ts'
type Props = { prefs: Preferences; analyze: (g: Match, index: number) => void }
const host = roomHost()
function Invitation({ id }: { id: string }) {
  const t = useText()
  return (
    <div className="stack">
      <strong>{t('roomCode')}</strong>
      <span className="roomCode">{pretty(id)}</span>
      <label>
        {t('inviteFriend')}
        <input readOnly value={invite(id)} onFocus={(e) => e.target.select()} />
      </label>
      <Copy value={invite(id)} />
    </div>
  )
}
export default function Online(props: Props) {
  const t = useText()
  const target = clean(new URLSearchParams(location.hash.split('?')[1]).get('room') || '')
  const [seats] = useState(tickets),
    ticket = seats.find((s) => s.id === target)
  const [id, edit] = useState(target),
    [pref, set] = useState<Side | 'random'>('random')
  const [variant, setVariant] = useState<'R' | 'D'>('R')
  const [slot, offer] = useState<Side>(),
    [error, warn] = useState<Word>(),
    [busy, lock] = useState(false)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  async function enter(op: 'create' | 'check' | 'join') {
    if (busy) return
    if (op !== 'create' && !validCode(id)) return warn('roomInvalid')
    const controller = new AbortController()
    request.current = controller
    lock(true)
    warn(undefined)
    try {
      const key = freshKey()
      if (op !== 'check') {
        try {
          localStorage.setItem(prefix + 'test', '1')
          localStorage.removeItem(prefix + 'test')
        } catch {
          return warn('roomStorage')
        }
      }
      const response = await fetch(host + '/rooms', {
        method: 'POST',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(9000)]),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          v: 1,
          op,
          ...(op === 'create' ? { side: pref, key } : op === 'check' ? { id } : { id, key }),
        }),
      })
      if (!response.ok)
        return warn(
          response.status === 410
            ? 'roomExpired'
            : response.status === 409
              ? 'roomFull'
              : 'roomUnavailable',
        )
      const data = await response.json()
      if (controller.signal.aborted) return
      if (op === 'check') {
        setVariant(data.variant === 'R' ? 'R' : 'D')
        return offer(data.side)
      }
      if (!validCode(data.id) || !(data.expires > Date.now())) return warn('roomUnavailable')
      try {
        store({ id: data.id, key, expires: data.expires })
      } catch {
        return warn('roomStorage')
      }
      if (target === data.id) location.reload()
      else location.hash = 'online?room=' + data.id
    } catch {
      warn('roomUnavailable')
    } finally {
      lock(false)
    }
  }
  if (ticket && host) return <Game ticket={ticket} {...props} />
  return (
    <main className="roomPage stack" tabIndex={-1}>
      <section className="stack">
        <h1>{t('online')}</h1>
        <p>{t('roomIntro')}</p>
        {!host ? (
          <p role="status">{t('roomUnavailable')}</p>
        ) : (
          <>
            {!target && (
              <>
                <p>{t('R')}</p>
                <div className="choice teams">
                  {(['hens', 'foxes', 'random'] as const).map((s) => (
                    <button key={s} onClick={() => set(s)} aria-pressed={s === pref}>
                      {t(s)}
                    </button>
                  ))}
                </div>
                <button className="primary" disabled={busy} onClick={() => enter('create')}>
                  {t('createRoom')}
                </button>
              </>
            )}
            <label>
              {t('roomCode')}
              <input
                value={id}
                disabled={busy}
                autoComplete="off"
                maxLength={26}
                onChange={(e) => {
                  offer(undefined)
                  warn(undefined)
                  edit(clean(e.target.value))
                }}
              />
            </label>
            {slot ? (
              <>
                <p>{t(variant)}</p>
                <p>{t('guestWait', t(opposite(slot)))}</p>
                <button disabled={busy} className="primary" onClick={() => enter('join')}>
                  {t('joinRoom', t(slot))}
                </button>
              </>
            ) : (
              <button
                disabled={busy || !id}
                onClick={() =>
                  seats.some((x) => x.id === id)
                    ? (location.hash = 'online?room=' + id)
                    : enter('check')
                }
              >
                {t('checkRoom')}
              </button>
            )}
            {busy && <p role="status">{t('connecting')}</p>}
            {error && <p role="alert">{t(error)}</p>}
            {!!seats.length && (
              <>
                <h2>{t('roomGames')}</h2>
                {seats.map((x) => (
                  <a key={x.id} href={invite(x.id)}>
                    {pretty(x.id)}
                  </a>
                ))}
              </>
            )}
          </>
        )}
        <a href="#play">{t('back')}</a>
      </section>
    </main>
  )
}
function Game({ prefs, analyze, ticket }: Props & { ticket: Ticket }) {
  const t = useText(),
    [r, set] = useState<Snapshot>(),
    [status, say] = useState<Word>('connecting'),
    [attempt, retry] = useState(0)
  const [swap, toggle] = useState(false),
    [dialog, ask] = useState<'resign' | 'roomLeave'>()
  const socket = useRef<WebSocket | null>(null),
    [pending, lock] = useState(false)
  const timeout = useRef(0)
  useEffect(() => {
    let stopped = false,
      count = 0,
      timer = 0
    function connect() {
      clearTimeout(timer)
      if (stopped) return
      if (Date.now() >= ticket.expires) {
        say('roomExpired')
        return
      }
      say(count ? 'reconnecting' : 'connecting')
      const ws = new WebSocket(host.replace(/^http/, 'ws') + '/socket', [
        'fox-v1',
        'r.' + ticket.id,
        's.' + ticket.key,
      ])
      socket.current = ws
      timer = window.setTimeout(() => ws.close(), 9000)
      ws.onmessage = (e) => {
        if (stopped || socket.current !== ws) return
        clearTimeout(timeout.current)
        clearTimeout(timer)
        try {
          const state = JSON.parse(e.data)
          if (state.v !== 1 || state.id !== ticket.id) throw Error()
          if (state.result) ask(undefined)
          set(state)
          say('onlineNow')
          lock(false)
          count = 0
        } catch {
          ws.close()
        }
      }
      ws.onclose = (e) => {
        if (stopped || socket.current !== ws) return
        clearTimeout(timer)
        clearTimeout(timeout.current)
        lock(false)
        if (e.code === 4001 || Date.now() >= ticket.expires) {
          say('roomExpired')
          return
        }
        if (e.code === 4002) {
          say('roomOther')
          return
        }
        if (count >= 5) {
          say('roomUnavailable')
          return
        }
        say('reconnecting')
        timer = window.setTimeout(connect, 500 * 2 ** count++)
      }
    }
    const refresh = () => {
      if (document.visibilityState === 'visible' && socket.current?.readyState === 1) {
        socket.current?.close()
      }
    }
    const offline = () => socket.current?.close()
    const revoked = (e: StorageEvent) => {
      if ((!e.key || e.key === prefix + ticket.id) && !e.newValue) location.hash = 'online'
    }
    const expire = window.setTimeout(
      () => {
        say('roomExpired')
        socket.current?.close()
        tickets()
      },
      Math.max(1, ticket.expires - Date.now()),
    )
    window.addEventListener('storage', revoked)
    window.addEventListener('offline', offline)
    document.addEventListener('visibilitychange', refresh)
    connect()
    return () => {
      stopped = true
      clearTimeout(timer)
      clearTimeout(expire)
      clearTimeout(timeout.current)
      socket.current?.close()
      window.removeEventListener('storage', revoked)
      window.removeEventListener('offline', offline)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [ticket, attempt])
  const game = useMemo(() => {
    if (!r) return
    const g = unpack({
      format: 'fox-hen/2',
      config: { ...initial.defaults, variant: r.variant ?? 'D', mode: 'local', side: side(r, r.seat) },
      human: side(r, r.seat),
      date: r.created,
      start: r.variant ? r.start + '|' + r.start + ':1' : r.start,
      moves: r.moves,
      onlineResult: r.result,
    })
    if (positionKey(at(g.history)) !== r.position) throw Error('Room mismatch')
    return g
  }, [r])
  const message = (
    <div role="status" className="stack">
      <strong>{t(status)}</strong>
      {(status === 'roomUnavailable' || status === 'roomOther') && (
        <button onClick={() => retry((i) => i + 1)}>{t('retry')}</button>
      )}
      {r?.rejected && <p>{t('roomRejected')}</p>}
    </div>
  )
  if (!r || !game)
    return (
      <main className="roomPage">
        <section className="stack">
          {message}
          <a href="#online">{t('back')}</a>
        </section>
      </main>
    )
  const h = game.history,
    state = at(h),
    me = side(r, r.seat),
    mine = state.turn === me
  const active = status === 'onlineNow' && !pending && !!r.joined
  const send = (op: Op, move?: string) => {
    const ws = socket.current
    if (!active || !ws || ws.readyState !== 1) return
    lock(true)
    ws.send(
      JSON.stringify({
        v: 1,
        id: r.id,
        op,
        rev: r.rev,
        match: r.match,
        move,
        swap: op === 'REMATCH' ? swap : undefined,
      }),
    )
    timeout.current = window.setTimeout(() => ws.close(), 9000)
  }
  const leave = () => {
    try {
      localStorage.removeItem(prefix + r.id)
    } catch {}
    location.hash = 'play'
  }
  const end = r.result
  const buttons = (accept: Op) => (
    <div className="actions">
      <button disabled={!active} className="primary" onClick={() => send(accept)}>
        {t('acceptRequest')}
      </button>
      <button disabled={!active} onClick={() => send('DECLINE')}>
        {t('declineRequest')}
      </button>
    </div>
  )
  return (
    <main className="layout onlinePage" tabIndex={-1}>
      <Result key={r.id + '-' + r.match} end={end}>
        {(done) => (
          <>
            {r.again ? (
              <button className="primary" onClick={done}>
                {t('close')}
              </button>
            ) : (
              <button
                className="primary"
                disabled={!active}
                onClick={() => {
                  done()
                  send('REMATCH')
                }}
              >
                {t('askAgain')}
              </button>
            )}
            <button
              onClick={() => {
                done()
                analyze(game, h.index)
              }}
            >
              {t('review')}
            </button>
            {!r.again && (
              <label>
                <input type="checkbox" checked={swap} onChange={(e) => toggle(e.target.checked)} />{' '}
                {t('swap')}
              </label>
            )}
          </>
        )}
      </Result>
      <div className="board-area">
        <Surface
          key={r.match}
          state={state}
          variant={game.config.variant}
          player={me}
          prefs={prefs}
          last={h.entries[h.index].move}
          clear={r.rev}
          onMove={
            !end && mine && active && r.moves.length < 2000 ? (m) => send('MOVE', code(m)) : undefined
          }
        />
        <section role="status" className="puzzleFeedback">
          <strong>
            {t(
              !r.joined
                ? 'waitFriend'
                : end
                  ? end.reason === 'agreement'
                    ? 'agreeDraw'
                    : end.winner === 'draw'
                      ? 'draw'
                      : end.winner === 'hens'
                        ? 'henWin'
                        : 'foxWin'
                  : mine
                    ? 'yourTurn'
                    : 'theirTurn',
            )}
          </strong>
          {end?.reason === 'threefold' && <p>{t('repeatReason')}</p>}
          {end?.reason === 'resign' && <p>{t(end.winner === 'hens' ? 'resignFoxes' : 'resignHens')}</p>}
          {!end && r.moves.length >= 2000 && <p>{t('turnLimit')}</p>}
        </section>
      </div>
      <aside>
        <p className="minor">{t(game.config.variant)}</p>
        <section className="status stack">
          <div className="eyebrow">
            {t('online')} · {t('matchNumber', r.match)}
          </div>
          <h1>
            {t('you')} · {t(me)}
          </h1>
          <p>
            {t('opponent')} · {t(opposite(me))}
          </p>
          {message}
          {r.joined && !r.connected && status === 'onlineNow' && (
            <strong role="status">{t('opponentGone')}</strong>
          )}
          {!r.joined ? (
            <Invitation id={r.id} />
          ) : end ? (
            <>
              {r.again ? (
                <>
                  <p>
                    {t(r.again.by === r.seat ? 'againSent' : 'againAsked')} ·{' '}
                    {t(r.again.swap ? 'swap' : 'sameSeats')}
                  </p>
                  {r.again.by !== r.seat && buttons('AGAIN')}
                </>
              ) : (
                <>
                  <label>
                    <input type="checkbox" checked={swap} onChange={(e) => toggle(e.target.checked)} />{' '}
                    {t('swap')}
                  </label>
                  <button disabled={!active} onClick={() => send('REMATCH')}>
                    {t('askAgain')}
                  </button>
                </>
              )}
              <button className="primary" onClick={() => analyze(game, h.index)}>
                {t('analyze')}
              </button>
              <details>
                <summary>{t('shareGame')}</summary>
                <Copy game value={JSON.stringify({ ...pack(game), onlineResult: end })} />
              </details>
            </>
          ) : (
            <>
              {r.offer === undefined ? (
                <button disabled={!active} onClick={() => send('OFFER')}>
                  {t('offerDraw')}
                </button>
              ) : r.offer === r.seat ? (
                <p>{t('drawSent')}</p>
              ) : (
                <>
                  <strong>{t('drawAsked')}</strong>
                  {buttons('ACCEPT')}
                </>
              )}
              <button disabled={!active} onClick={() => ask('resign')}>
                {t('resign')}
              </button>
            </>
          )}
        </section>
        {r.joined && (
          <section className="stack">
            <h2>{t('roomMoves')}</h2>
            {!h.index ? (
              <p>{t('noMoves')}</p>
            ) : (
              <ol className="historyList" reversed>
                {h.entries
                  .slice(1)
                  .reverse()
                  .map((e, i) => (
                    <li key={i}>{notation(e.move!)}</li>
                  ))}
              </ol>
            )}
            <details>
              <summary>{t('roomCode')}</summary>
              <Invitation id={r.id} />
            </details>
          </section>
        )}
        <section className="stack">
          <p>{t('roomUntil', new Date(ticket.expires).toLocaleString(prefs.lang))}</p>
          <button onClick={() => ask('roomLeave')}>{t('roomLeave')}</button>
        </section>
      </aside>
      {dialog && (
        <Modal title={t(dialog)} close={() => ask(undefined)}>
          <div className="stack">
            <p>{t(dialog === 'roomLeave' ? 'leaveForever' : 'resignNote')}</p>
            <div className="actions">
              <button onClick={() => ask(undefined)}>{t('cancel')}</button>
              <button
                className="primary"
                onClick={() => {
                  ask(undefined)
                  if (dialog === 'roomLeave') leave()
                  else send('RESIGN')
                }}
              >
                {t(dialog)}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </main>
  )
}
