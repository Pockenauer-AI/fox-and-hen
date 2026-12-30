// Optional developer verification. Normal builds use the pinned binary.
import { kernelPin } from '../kernelPin.ts'
import assert from 'node:assert/strict'
import { copyFileSync, mkdtempSync, readFileSync, existsSync, unlinkSync, rmdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
const rust = (...args) => execFileSync('rustc', args, { windowsHide: true, encoding: 'utf8' }).trim()
export function compile(directory) {
const target = 'wasm32-unknown-unknown'
const version = rust('-Vv')
assert.match(version, /^rustc 1\.83\.0 /)
const host = version.match(/^host: (\S+)$/m)[1]
const std = rust('--print', 'sysroot')
const sysroot = resolve(directory || std)
const linker = join(std, 'lib', 'rustlib', host, 'bin', 'rust-lld' + (process.platform === 'win32' ? '.exe' : ''))
assert(existsSync(join(sysroot, 'lib', 'rustlib', target, 'lib')), 'Install the matching wasm32-unknown-unknown Rust standard library')
const scratch = mkdtempSync(join(tmpdir(), 'fox-compile-'))
const generated = []
try {
  for (const name of [...kernelPin.sources, 'h8v.bin']) {
    assert(/^[a-z0-9]+\.(?:rs|bin|q8)$/.test(name))
    const path = join(scratch, name)
    copyFileSync((name === 'h8v.bin' ? 'website/assets/' : 'website/portable/') + name, path)
    generated.push(path)
  }
  const output = join(scratch, 'module.wasm')
  generated.push(output)
  rust('--edition', '2021', '--crate-name', 'cross33', '--crate-type=cdylib',
    '--target',target, '--sysroot',sysroot, '-Clinker=' + linker, '-Copt-level=3',
    '-Clink-arg=-zstack-size=2097152','-Clto=fat','-Cpanic=abort','-Cstrip=symbols',
    '-Ccodegen-units=1','-Ctarget-feature=+simd128',
    '--remap-path-prefix',std+'=rust','--remap-path-prefix',process.cwd()+'=project',
    '--remap-path-prefix',scratch+'=core',join(scratch,'abi.rs'),'-o',output)
  const bytes = readFileSync(output)
  assert(WebAssembly.validate(bytes))
  return bytes
} finally {
  for (const path of generated) if (existsSync(path)) unlinkSync(path)
  // Never delete unexpected files left by the compiler.
  try { rmdirSync(scratch) } catch { console.warn('Check the compiler scratch folder', scratch) }
}
}
if (import.meta.main) {
  const bytes = compile(process.argv[2])
  assert.equal(bytes.length, kernelPin.bytes)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), kernelPin.sha)
  assert(bytes.equals(readFileSync('website/assets/cross33.wasm')))
  console.log('Reproduced search module', kernelPin.name, bytes.length, kernelPin.sha)
}
