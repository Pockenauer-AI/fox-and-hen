// The inference functions only need rules, move notation and the independent reflection map.
export { defaultRules as D } from '../src/engine/index.ts'
export * as ref from '../src/reference/engine.ts'
export { code } from '../src/exact/schema.ts'
export function read(): never {
  throw Error('Offline loader unavailable')
}
export { read as sha, read as load }
