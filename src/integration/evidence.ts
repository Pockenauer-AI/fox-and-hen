import type { Outcome, Variant } from '../exact/schema.ts'
type Fact={label:Outcome|'UNKNOWN',dtm:number|null}
type Region={
  lookupValue(n:number):Fact|undefined
  actions(key:string,objective:string):readonly string[]
  lookupOutcome(key:string):string|undefined
  lookupPolicy(key:string):string|undefined
  lookupSafety(key:string):number
}
// Browser-only contract for the compiled search. The private evidence builder is not distributed.
export interface Probe{
 readonly variant:Variant
 readonly ids:readonly string[]
 readonly foldable:boolean
 readonly regions:readonly Region[]
 fact(n:number):Fact
 policy(key:string):{action:string,policy:string}|undefined
 outcome(key:string):string|undefined
 explain(key:string):undefined
}
