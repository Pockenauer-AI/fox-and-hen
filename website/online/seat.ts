import { validCode, validToken } from '../../rooms/game.ts'
export const prefix = 'fox-hen.seat.'
export type Ticket = { id: string; key: string; expires: number }
export function tickets() {
  const rooms: Ticket[] = []
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const field = localStorage.key(i)
      if (!field?.startsWith(prefix)) continue
      try {
        const x = JSON.parse(localStorage.getItem(field)!)
        if (
          validToken(x.key) &&
          validCode(x.id) &&
          field === prefix + x.id &&
          Number.isSafeInteger(x.expires) &&
          x.expires > Date.now()
        ) {
          rooms.push(x)
          continue
        }
      } catch {}
      localStorage.removeItem(field)
    }
  } catch {}
  return rooms
}
export function store(ticket: Ticket) {
  localStorage.setItem(prefix + ticket.id, JSON.stringify(ticket))
}
export function freshKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
}
export function invite(id: string) {
  return location.origin + location.pathname + '#online?room=' + id
}
export const pretty = (s: string) => s.match(/.{1,5}/g)?.join(' ') || ''
export const clean = (s: string) => s.toUpperCase().replace(/[-\s]/g, '')
