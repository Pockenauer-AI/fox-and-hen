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

// The local HTTP tests and the deployment verifier use the same ordered
// rules as the Pages file. A detach only removes an earlier matching rule.
export function responseHeaders(text: string, pathname: string) {
  const resolved = new Map<string, string>()
  for (const block of text.trim().split(/\r?\n(?=\/)/)) {
    const [pattern, ...lines] = block.split(/\r?\n/)
    const [start, tail, extra] = pattern.split('*')
    if (extra !== undefined) throw Error('More than one wildcard')
    if (tail === undefined ? pattern !== pathname :
        !pathname.startsWith(start) || !pathname.endsWith(tail) || pathname.length < start.length + tail.length) continue
    for (const raw of lines) {
      const line = raw.trim()
      if (!line || line.startsWith('#')) continue
      if (line.startsWith('! ')) {
        resolved.delete(line.slice(2).trim().toLowerCase())
        continue
      }
      const i = line.indexOf(':')
      if (i < 1) throw Error('Invalid header')
      const key = line.slice(0, i).toLowerCase()
      const value = line.slice(i + 1).trim()
      resolved.set(key, resolved.has(key) ? resolved.get(key) + ', ' + value : value)
    }
  }
  return resolved
}
