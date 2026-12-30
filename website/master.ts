// Fixed at build time. Save data, preferences, requests and URL fields
// cannot select an alternative playing policy in a normal game.
type SearchPlan = { engine: string; mode: number | null; multi: boolean }
export const searchPlan: { foxes: SearchPlan; hens: SearchPlan } = {
  foxes: { engine: 'G4leaf-PV/WASM', mode: 3, multi: false },
  hens: { engine: 'H6-noValue', mode: null, multi: true },
}
export const masterPolicy = {
  foxes: searchPlan.foxes.engine,
  hens: searchPlan.hens.engine,
  proofs: true,
}
