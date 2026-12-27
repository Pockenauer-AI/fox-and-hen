// Public deployment settings. No API credentials, account IDs or seat tokens.
import { existsSync, readFileSync } from 'node:fs'
export function services() {
  const source = 'website/hosting.local'
  const input = existsSync(source) ? JSON.parse(readFileSync(source, 'utf8')) : {}
  const { rooms = '', analytics = '', github = false } = input
  if (rooms && !/^https:\/\/fox-and-hen-rooms\.[a-z0-9-]+\.workers\.dev$/.test(rooms))
    throw Error('Invalid room origin')
  if (analytics && !/^[a-f0-9]{32}$/.test(analytics))
    throw Error('Expected only the public Web Analytics site token')
  return { rooms, analytics, github: github === true }
}
export function headers(settings = services()) {
  const { rooms, analytics } = settings
  let s = readFileSync('website/_headers', 'utf8')
  if (rooms)
    s = s.replace(
      "connect-src 'self'",
      "connect-src 'self' " + rooms + ' ' + rooms.replace('https:', 'wss:'),
    )
  if (analytics)
    s = s
      .replace("script-src 'self'", "script-src 'self' https://static.cloudflareinsights.com")
      .replace("connect-src 'self'", "connect-src 'self' https://cloudflareinsights.com")
  return s
}
