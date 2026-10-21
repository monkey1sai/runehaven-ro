import type { Command } from '../pvp';
import { ARCH } from '../../config/archStudy';
export interface PerceivedActor { id:string;hostile:boolean;alive:boolean;cast:null|{endsAt:number;interruptible:boolean} }
/** A0 only: failed/unvalidated remote advice never takes precedence over the player order. */
export class InterruptCompanion {
 #order:string|null=null;#revision=0;#status='offline';
 constructor(readonly actorId:string,requestAdvice:()=>Promise<unknown>){
  // Fire and forget; no await in the world/BT loop. There is no tactic-adoption API in A0.
  try{Promise.resolve(requestAdvice()).then(()=>{this.#status='invalid-reply';},()=>{this.#status='offline';});this.#status='pending';}catch{this.#status='offline';}
 }
 order(target:string){this.#order=target;this.#revision++;}
 step(visible:PerceivedActor[],now:number):Command|null {
  if(this.#status==='pending'&&now>=ARCH.adviceDeadlineMs)this.#status='timeout';
  const target=visible.find(v=>v.id===this.#order&&v.hostile&&v.alive&&v.cast?.interruptible&&v.cast.endsAt>now);
  return target?{type:'cast',actorId:this.actorId,skillId:this.actorId+'/interrupt',targetId:target.id}:null;
 }
 snapshot(){return {actorId:this.actorId,order:this.#order,orderRevision:this.#revision};}
 // Transport diagnostics are not authority, excluded from deterministic combat state.
 adviceStatus(){return this.#status;}
}
