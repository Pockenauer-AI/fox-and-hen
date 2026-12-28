import {
  alphabet,
  validCode,
  validToken,
  transition,
  start,
  view,
  join,
  opposite,
  type Room,
  type Seat,
} from './game.ts'
type Env = { ROOM: DurableObjectNamespace; LIMIT: RateLimit; CREATE: RateLimit; LOCAL?: string }
type Attachment = { seat: Seat; window: number; count: number; retired?: boolean }
function random(n: number) {
  return crypto.getRandomValues(new Uint8Array(n))
}
async function digest(key: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
  return Array.from(new Uint8Array(buf), (n) => n.toString(16).padStart(2, '0')).join('')
}
function reply(status: number, data: unknown = null) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
}
async function input(req: Request) {
  if (req.headers.get('Content-Type') !== 'application/json' || !req.body) return
  const reader = req.body.getReader(),
    decoder = new TextDecoder('utf-8', { fatal: true })
  let body = '',
    n = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if ((n += value.byteLength) > 512) {
        void reader.cancel()
        return
      }
      body += decoder.decode(value, { stream: true })
    }
    const p = JSON.parse(body + decoder.decode())
    if (p?.v !== 1 || !['create', 'join', 'check'].includes(p.op)) return
    if (p.op === 'create' ? !['foxes', 'hens', 'random'].includes(p.side) : !validCode(p.id)) return
    if (p.op !== 'check' && !validToken(p.key)) return
    if (
      Object.keys(p).some(
        (k) =>
          !['v', 'op', p.op === 'create' ? 'side' : 'id', p.op === 'check' ? 'id' : 'key'].includes(k),
      )
    )
      return
    return p
  } catch {
    return
  }
}
function protocol(req: Request) {
  const [version, room, key, ...extra] = (req.headers.get('Sec-WebSocket-Protocol') || '')
    .split(',')
    .map((s) => s.trim())
  if (
    extra.length ||
    version !== 'fox-v1' ||
    !room?.startsWith('r.') ||
    !key?.startsWith('s.') ||
    !validCode(room.slice(2)) ||
    !validToken(key.slice(2))
  )
    return
  return { id: room.slice(2), key: key.slice(2) }
}
async function route(req: Request, env: Env, origin: string) {
  const path = new URL(req.url).pathname
  if (path === '/rooms' && req.method === 'OPTIONS')
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '600',
        Vary: 'Origin',
      },
    })
  const ip = req.headers.get('CF-Connecting-IP') || 'local'
  if (!(await env.LIMIT.limit({ key: ip })).success) return reply(429)
  if (
    path === '/socket' &&
    req.method === 'GET' &&
    req.headers.get('Upgrade')?.toLowerCase() === 'websocket'
  ) {
    const auth = protocol(req)
    if (!auth) return reply(403)
    return env.ROOM.get(env.ROOM.idFromName(auth.id)).fetch(req)
  }
  if (req.method !== 'POST' || path !== '/rooms') return reply(404)
  const p = await input(req)
  if (!p) return reply(400)
  if (p.op === 'create') {
    if (!(await env.CREATE.limit({ key: ip })).success) return reply(429)
    p.id = Array.from(random(20), (n) => alphabet[n & 31]).join('')
    if (p.side === 'random') p.side = random(1)[0] & 1 ? 'hens' : 'foxes'
  }
  return env.ROOM.get(env.ROOM.idFromName(p.id)).fetch('https://room/internal', {
    method: 'POST',
    body: JSON.stringify(p),
  })
}
export default {
  async fetch(req: Request, env: Env) {
    const origin = req.headers.get('Origin') || '',
      url = new URL(req.url)
    const local =
      env.LOCAL === 'yes' &&
      ['localhost', '127.0.0.1'].includes(url.hostname) &&
      /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)
    if ((!local && origin !== 'https://fox-and-hen.pages.dev') || url.search) return reply(403)
    try {
      const res = await route(req, env, origin)
      if (res.status === 101 || req.method === 'OPTIONS') return res
      const copy = new Response(res.body, res)
      copy.headers.set('Access-Control-Allow-Origin', origin)
      copy.headers.set('Vary', 'Origin')
      return copy
    } catch {
      return reply(503)
    }
  },
}
export class MatchRoom {
  ctx: DurableObjectState
  constructor(ctx: DurableObjectState) {
    this.ctx = ctx
  }
  async current() {
    const r = await this.ctx.storage.get<Room>('state')
    if (r && Date.now() >= r.expires) {
      await this.erase()
      return
    }
    return r
  }
  async erase() {
    for (const ws of this.ctx.getWebSockets()) this.close(ws, 4001)
    await this.ctx.storage.deleteAll()
  }
  async alarm() {
    const r = await this.ctx.storage.get<Room>('state')
    if (r && Date.now() < r.expires) await this.ctx.storage.setAlarm(r.expires)
    else await this.erase()
  }
  close(ws: WebSocket, status: number) {
    try {
      ws.serializeAttachment({ retired: true })
      ws.close(status)
    } catch {}
  }
  send(r: Room, ws: WebSocket, rejected = false) {
    const a = ws.deserializeAttachment() as Attachment
    if (!a || a.retired) return
    const connected = this.ctx
      .getWebSockets(String(1 - a.seat))
      .some((s) => s.readyState === 1 && !s.deserializeAttachment()?.retired)
    try {
      ws.send(JSON.stringify({ ...view(r, a.seat, connected), rejected }))
    } catch {
      this.close(ws, 1011)
    }
  }
  broadcast(r: Room) {
    for (const ws of this.ctx.getWebSockets()) this.send(r, ws)
  }
  async fetch(req: Request) {
    const auth = protocol(req)
    const p =
      auth ?? (await req.json<{ op: string; id: string; side: 'hens' | 'foxes'; key?: string }>())
    const hash = p.key ? await digest(p.key) : ''
    // All awaits after this point are storage operations protected by DO input gates.
    let r = await this.current()
    if (auth) {
      if (!r) return reply(410)
      const seat = r.keys.indexOf(hash)
      if (seat !== 0 && seat !== 1) return reply(403)
      const [client, server] = Object.values(new WebSocketPair())
      for (const old of this.ctx.getWebSockets(String(seat))) this.close(old, 4002)
      this.ctx.acceptWebSocket(server, [String(seat)])
      server.serializeAttachment({ seat, window: Date.now(), count: 0 })
      this.broadcast(r)
      return new Response(null, {
        status: 101,
        webSocket: client,
        headers: { 'Sec-WebSocket-Protocol': 'fox-v1' },
      })
    }
    if (!('op' in p)) return reply(400)
    if (p.op === 'create') {
      if (r) return reply(409)
      r = start(p.id, hash, p.side, Date.now())
      await this.ctx.storage.transaction(async (tx) => {
        await tx.setAlarm(r!.expires)
        await tx.put('state', r!)
      })
      return reply(200, { id: r.id, expires: r.expires })
    }
    if (!r) return reply(410)
    if (p.op === 'check')
      return r.keys[1] ? reply(409) : reply(200, { side: opposite(r.host), variant: r.variant ?? 'D' })
    const next = join(r, hash)
    if (!next) return reply(409)
    await this.ctx.storage.put('state', next)
    this.broadcast(next)
    return reply(200, { id: next.id, expires: next.expires })
  }
  async webSocketMessage(ws: WebSocket, body: string | ArrayBuffer) {
    const a = ws.deserializeAttachment() as Attachment
    if (!a || a.retired) return
    if (typeof body !== 'string' || body.length > 512 || new TextEncoder().encode(body).length > 512)
      return this.close(ws, 1009)
    if (Date.now() - a.window > 10000) {
      a.window = Date.now()
      a.count = 0
    }
    if (++a.count > 24) return this.close(ws, 1008)
    ws.serializeAttachment(a)
    let p: unknown
    try {
      p = JSON.parse(body)
    } catch {
      return this.close(ws, 1008)
    }
    const r = await this.current()
    if (!r) return this.close(ws, 4001)
    if (ws.deserializeAttachment()?.retired) return
    const next = transition(r, a.seat, p, Date.now())
    if (!next) return this.send(r, ws, true)
    await this.ctx.storage.put('state', next)
    this.broadcast(next)
  }
  async webSocketClose(ws: WebSocket) {
    this.close(ws, 1000)
    const r = await this.current()
    if (r) this.broadcast(r)
  }
  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws)
  }
}
