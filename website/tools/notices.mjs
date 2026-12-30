import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const read = (file) => readFileSync(file, 'utf8').replaceAll('\r', '').trim()
const root = JSON.parse(read('package-lock.json')).packages
const packages = [
  'react',
  'react-dom',
  'scheduler',
  'vite',
  'rollup',
  '@fontsource-variable/dm-sans',
  '@fontsource/fraunces',
]
const urls = [
  'https://github.com/facebook/react',
  'https://github.com/facebook/react',
  'https://github.com/facebook/react',
  'https://github.com/vitejs/vite',
  'https://github.com/rollup/rollup',
  'https://github.com/googlefonts/dm-fonts',
  'https://github.com/undercasetype/Fraunces',
]
let notices =
  '# Fox & Hen · Third-party notices\n\nThese terms cover the components identified below. The game, illustrations, research and model data are separate. Puzzle data and the room server are also original project material. The server bundles the project’s own rules engine. Its emulator, test client and deployment tools are development dependencies installed separately from rooms/package-lock.json. No Cloudflare beacon code is bundled.\n'
for (const [i, name] of packages.entries()) {
  const path = 'node_modules/' + name
  const installed = JSON.parse(read(path + '/package.json'))
  assert.equal(installed.version, root[path].version)
  let body = read(path + '/LICENSE' + (i === 3 || i === 4 ? '.md' : ''))
  if (i === 3 || i === 4) body = body.split(/\n# Licenses of bundled dependencies/)[0].trim()
  assert.match(body, i < 5 ? /Permission is hereby granted/ : /SIL OPEN FONT LICENSE/i)
  notices +=
    '\n## ' +
    name +
    ' ' +
    installed.version +
    '\n\n' +
    urls[i] +
    '\nhttps://www.npmjs.com/package/' +
    name +
    '/v/' +
    installed.version +
    '\n\n```text\n' +
    body +
    '\n```\n'
}
notices +=
  '\n## Rust runtime in the optional WebAssembly search module\n\n' +
  'The following notices accompany the Rust standard library distribution. ' +
  'Compiler components listed in its copyright file may be build tools only.\n\n```text\n' +
  read('website/portable/rust-notices.txt') + '\n```\n'
if (process.argv.includes('--write')) writeFileSync('THIRD_PARTY_NOTICES.md', notices)
else
  assert.equal(
    read('THIRD_PARTY_NOTICES.md'),
    notices.trim(),
    'Review licence changes and regenerate notices',
  )
