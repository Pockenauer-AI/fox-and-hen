import { catalogueHash } from '../puzzles/hash.ts'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { extname } from 'node:path'
import { valueDigest } from '../valueDigest.ts'
import { frontier } from '../tinyFrontier.ts'
import { locked } from '../locked.ts'
import { release } from '../release.ts'
import { kernelPin } from '../kernelPin.ts'
import './notices.mjs'
import { headers as siteHeaders, responseHeaders } from '../hosting.ts'

const read = (f) => readFileSync(f)
export const hash = (b) => createHash('sha256').update(b).digest('hex')
export const json = (f) => JSON.parse(read(f))
export const save = (f, o) => writeFileSync(f, JSON.stringify(o, null, 2) + '\n')
const mime = {
  '.html': 'text/html',
  '.js': '(?:text|application)/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain',
  '.svg': 'image/svg\\+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}
const copies = {
  'fox.svg': 'public/fox.svg',
  'licences.txt': 'THIRD_PARTY_NOTICES.md',
  _headers: 'website/_headers',
  '404.html': 'website/404.html',
}
const content = { table: 'd', proof: 'sparse', book: 'book', h7: 'v1', h6: 'noValue', h5: 'H5' }
const fonts = {
  'dm-sans-latin-ext-wght-normal.woff2': '@fontsource-variable/dm-sans',
  'dm-sans-latin-wght-normal.woff2': '@fontsource-variable/dm-sans',
  'fraunces-latin-600-normal.woff': '@fontsource/fraunces',
  'fraunces-latin-600-normal.woff2': '@fontsource/fraunces',
}
const privatePath =
  /[a-z]:[\\/]+(?:Users|SPEICHER|Windows|home)[\\/]|file:\/\/\/|(?:^|["'\s])\/(?:Users|home)\/|sourceMappingURL|lab\.html|\.env\b|BEGIN[ ][A-Z ]*PRIVATE KEY|(?:gh[pousr]_|github_pat_|sk-(?:live|proj)-|AKIA)[a-zA-Z0-9_-]{14,}|(?:cloudflare_api_token|api[_-]?key|access[_-]?token|password)\s*['"]?\s*[:=]\s*['"][^\s'"]{8,}|(?:results|experiments|fixtures|node_modules)\/[\w/-]+\.(?:json|ts|csv)/i

export function inventory(root = 'dist') {
  assert(lstatSync(root).isDirectory())
  const files = []
  function walk(rel) {
    for (const name of readdirSync(root + '/' + rel)) {
      const path = rel + name
      const info = lstatSync(root + '/' + path)
      if (info.isDirectory()) {
        assert.equal(path, 'assets')
        walk(path + '/')
        continue
      }
      assert(info.isFile() && info.size > 0 && info.size <= 25 * 2 ** 20, path)
      const bytes = read(root + '/' + path)
      if (!/\.(woff2?|bin)$/.test(path))
        assert(!privatePath.test(bytes.toString()), 'Review sensitive content in ' + path)
      files.push({ path, bytes: info.size, sha256: hash(bytes) })
    }
  }
  walk('')
  files.sort((a, b) => (a.path < b.path ? -1 : 1))
  const allowed = new Set()
  const expect = (path) => {
    const file = files.find((f) => f.path === path)
    assert(file, path)
    allowed.add(path)
    return file
  }
  const asset = (name, suffix) => {
    const path = files.find(
      (f) => f.path.startsWith('assets/' + name + '-') && f.path.endsWith('.' + suffix),
    )?.path
    assert(path && /^[\w-]+\.[a-z0-9]+$/.test(path.slice(7)), name)
    assert(/^[\w-]{8}$/.test(path.slice(name.length + 8, -suffix.length - 1)), path)
    return expect(path)
  }
  for (const [path, src] of Object.entries(copies))
    assert.equal(expect(path).sha256, hash(path === '_headers' ? siteHeaders() : read(src)), path)
  const html = read(root + '/' + expect('index.html').path).toString()
  const js = asset('index', 'js'),
    css = asset('index', 'css'),
    worker = asset('worker', 'js')
  const catalog = asset('catalogue', 'json')
  assert.equal(catalog.sha256, catalogueHash)
  for (const name of ['Online', 'Puzzles']) {
    const f = asset(name, 'js')
    assert(read(root + '/' + js.path).includes(f.path.slice(7)))
    if (name === 'Puzzles') assert(read(root + '/' + f.path).includes(catalog.path.slice(7)))
  }
  for (const f of [js, css]) assert(html.includes('"./' + f.path + '"'))
  assert(read(root + '/' + js.path).includes(worker.path.slice(7)))
  for (const [key, name] of Object.entries(content)) {
    const file = asset(name, key === 'table' ? 'bin' : 'json')
    assert.equal(file.sha256, release.sha[key], key)
    assert(read(root + '/' + worker.path).includes(file.path.slice(7)), name)
    if (key === 'table') assert.equal(read(root + '/' + file.path).readUInt16BE(0), 0x1f8b)
  }
  for (const [n, meta] of Object.entries(locked.parts)) {
    const pack = asset('locked' + n, 'bin')
    assert.equal(pack.sha256, meta.sha)
    assert.equal(pack.bytes, meta.bytes)
    assert(read(root + '/' + worker.path).includes(pack.path.slice(7)))
  }
  for (const [file, pkg] of Object.entries(fonts)) {
    const f = asset(...file.split('.'))
    assert.equal(f.sha256, hash(read('node_modules/' + pkg + '/files/' + file)))
    assert(read(root + '/' + css.path).includes(f.path.slice(7)))
  }
  for (const part of frontier.packs) {
    const file = asset(part.name, 'bin')
    assert.equal(file.sha256, part.sha)
    assert.equal(file.bytes, part.bytes)
    assert(read(root + '/' + worker.path).includes(file.path.slice(7)))
  }
  assert(files.length <= 20000)
  const h8 = asset('h8v', 'bin')
  const module = asset('cross33', 'wasm')
  assert.equal(module.sha256, kernelPin.sha)
  assert.equal(module.bytes, kernelPin.bytes)
  assert(read(root + '/' + worker.path).includes(module.path.slice(7)))
  assert(!html.includes(module.path.slice(7)))
  const binary = new WebAssembly.Module(read(root + '/' + module.path))
  assert.deepEqual(WebAssembly.Module.imports(binary).map(({module, name, kind}) => [module, name, kind]).sort(), [
    ['env', 'notify', 'function'], ['env', 'overdue', 'function'], ['env', 'probe', 'function'],
  ])
  assert.equal(h8.sha256, valueDigest)
  assert.equal(h8.bytes, 13168)
  assert(read(root + '/' + worker.path).includes(h8.path.slice(7)))
  assert.deepEqual(
    files.filter((f) => !allowed.has(f.path)),
    [],
  )
  assert.equal(files.length, 26 + frontier.packs.length)
  return {
    fingerprint: hash(JSON.stringify(files)),
    bytes: files.reduce((s, f) => s + f.bytes, 0),
    files,
  }
}

export function dependencies() {
  const entries = Object.entries(json('package-lock.json').packages).filter(([path]) => path)
  const prod = ['react', 'react-dom', 'scheduler', ...new Set(Object.values(fonts))]
  assert.deepEqual(
    entries
      .filter(([, p]) => !p.dev)
      .map(([k]) => k.replace(/^node_modules\//, ''))
      .sort(),
    prod.sort(),
  )
  const modules = ['main', 'worker', 'Puzzles', 'Online'].flatMap((x) =>
    json('website/results/platform/' + x + '-modules.json'),
  )
  for (const id of modules.filter((x) => x.includes('node_modules/')))
    assert(/^node_modules\/(react|react-dom|scheduler)\//.test(id.replace('\0', '')), id)
  const packages = entries.map(([path, p]) => ({
    path,
    version: p.version,
    license: p.license,
    role: p.dev
      ? ['node_modules/vite', 'node_modules/rollup'].includes(path)
        ? 'build with runtime helpers'
        : 'development/test/build only'
      : 'browser',
  }))
  save('website/results/platform/dependencies.json', packages)
}

export async function inspectHost(origin, manifest) {
  const reports = []
  for (const file of manifest.files) {
    if (file.path === '_headers') continue
    // Pages canonicalizes .html URLs. Verify its custom error body on a missing route.
    const errorPage = file.path === '404.html' && origin.startsWith('https://')
    const path = errorPage ? 'w5-missing-route' : file.path === 'index.html' ? '' : file.path
    const res = await fetch(origin + path, {
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
      headers: { 'accept-encoding': 'identity' },
    })
    assert.equal(res.status, errorPage ? 404 : 200, path)
    const headers = res.headers
    assert.match(
      headers.get('content-type') || '',
      new RegExp('^' + mime[extname(file.path)] + '(?:;|$)', 'i'),
    )
    const sha256 = hash(Buffer.from(await res.arrayBuffer()))
    assert.equal(sha256, file.sha256, path)
    if (path.endsWith('.bin')) assert(!headers.get('content-encoding'))
    for (const [key, expected] of responseHeaders(siteHeaders(), '/' + path)) {
      const received = headers.get(key) || ''
      assert(received.includes(expected), path + ' ' + key)
      if (key === 'content-security-policy') {
        assert(!received.includes("'unsafe-eval'"), path)
        assert.equal(received.includes("'wasm-unsafe-eval'"), /^assets\/worker-[\w-]+\.js$/.test(path), path)
      }
    }
    assert(!headers.get('set-cookie'), 'Review host cookies')
    reports.push({
      path,
      sha256,
      contentType: headers.get('content-type'),
      cache: headers.get('cache-control'),
    })
  }
  for (const path of [
    'lab.html',
    '.env',
    'package.json',
    'assets/missing.bin',
    'website/results/controls.json',
  ])
    assert.equal(
      (await fetch(origin + path, { redirect: 'manual', signal: AbortSignal.timeout(15000) }))
        .status,
      404,
      path,
    )
  return reports
}
