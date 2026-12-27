import { createServer } from 'node:http'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve, extname, sep } from 'node:path'
import { once } from 'node:events'
export const dir = process.env.FOX_DIST ?? 'dist'
export const suite = process.env.FOX_SUITE || 'platform'
if (!/^[a-z0-9-]+$/.test(suite)) throw Error('Invalid test directory')
export const shotsDir = 'website/screenshots/' + suite + '/'
mkdirSync('website/results/' + suite, { recursive: true })
mkdirSync(shotsDir, { recursive: true })
export const write = (name, x) =>
  writeFileSync('website/results/' + suite + '/' + name + '.json', JSON.stringify(x, null, 1) + '\n')
export async function run(test, { software = false } = {}) {
  const root = resolve(dir)
  const headers = readFileSync(root + '/_headers', 'utf8')
    .trim()
    .split(/\r?\n(?=\/)/)
    .map((rule) => {
      const [pattern, ...lines] = rule.split(/\r?\n/)
      return {
        pattern,
        fields: Object.fromEntries(
          lines.map((line) => [line.split(':')[0].trim(), line.slice(line.indexOf(':') + 1).trim()]),
        ),
      }
    })
  const server = createServer((req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    if (!path.startsWith('/fox/')) {
      res.writeHead(404)
      res.end()
      return
    }
    if (path === '/fox/test') {
      res.setHeader('content-type', 'text/html')
      res.end('<link rel=icon href="data:,">')
      return
    }
    const pathname = path.slice(4)
    for (const { pattern, fields } of headers)
      if (pattern.endsWith('*') ? pathname.startsWith(pattern.slice(0, -1)) : pattern === pathname)
        for (const [k, v] of Object.entries(fields))
          res.setHeader(
            k,
            process.env.FOX_LOCAL_ROOMS && k.toLowerCase() === 'content-security-policy'
              ? v.replace(
                  "connect-src 'self'",
                  "connect-src 'self' http://127.0.0.1:8787 ws://127.0.0.1:8787",
                )
              : v,
          )
    if (path === '/fox/_headers') {
      res.writeHead(404)
      res.end()
      return
    }
    if (path === '/fox/') path += 'index.html'
    const file = resolve(root, path.slice(5))
    try {
      if (!file.startsWith(root + sep)) throw Error()
      const data = readFileSync(file)
      res.writeHead(200, {
        'content-type':
          {
            '.js': 'text/javascript',
            '.css': 'text/css',
            '.json': 'application/json',
            '.html': 'text/html',
            '.svg': 'image/svg+xml',
            '.woff': 'font/woff',
            '.txt': 'text/plain; charset=utf-8',
            '.woff2': 'font/woff2',
          }[extname(file)] ?? 'application/octet-stream',
        'content-length': data.length,
      })
      res.end(data)
    } catch {
      res.writeHead(404)
      res.end()
    }
  })
  const { chromium } = await import('playwright-core').catch(
    () => import('../../.check/node_modules/playwright-core/index.mjs'),
  )
  const browser = await chromium.launch({
    ...(process.env.FOX_EXECUTABLE
      ? { executablePath: process.env.FOX_EXECUTABLE }
      : { channel: process.env.FOX_CHANNEL || 'chrome' }),
    headless: process.env.FOX_HEADED !== '1',
    args: ['--enable-precise-memory-info', ...(software ? ['--disable-gpu'] : [])],
  })
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const url =
      (process.argv[1].endsWith('public.mjs') && process.env.FOX_ORIGIN) ||
      'http://127.0.0.1:' + server.address().port + '/fox/'
    const file = readdirSync(dir + '/assets').find((x) => /^worker-.*\.js$/.test(x))
    if (!file) throw Error('Missing built worker')
    await test(browser, url, url + 'assets/' + file)
  } finally {
    await browser.close()
    server.close()
  }
}
