import {StoreAbort,type AtomicStudyStore,type SaveRecord} from '../../src/systems/saveStudy/types';
/** Test-only atomic storage + faults, not a fake repository or platform acceptance. */
export class MemoryStudyStore implements AtomicStudyStore {
 readonly name='rh:save-study/v1/domain';#data:unknown=null;#lease:object|null=null;#fault:'before'|'after'|null=null;
 #gate:Promise<void>|null=null;#held:Promise<void>=Promise.resolve();#signal=()=>{};
 acquireWriter(){if(this.#lease)return null;const lease={release:()=>{if(this.#lease===lease)this.#lease=null;}};this.#lease=lease;return lease;}
 owns(lease:object){return !!lease&&lease===this.#lease;}
 async read(){return structuredClone(this.#data);}
 async transact<T>(lease:object,update:(current:unknown)=>{next?:SaveRecord;result:T}):Promise<T>{
  if(!this.owns(lease))throw new StoreAbort('LEASE');const fault=this.#fault;this.#fault=null;
  const out=update(structuredClone(this.#data));if(fault==='before')throw new StoreAbort('before-commit');
  if(out.next!==undefined)this.#data=structuredClone(out.next);
  if(fault==='after')throw new Error('reply-lost-after-commit');
  if(this.#gate){const gate=this.#gate;this.#gate=null;this.#signal();await gate;}
  return structuredClone(out.result);
 }
 failNext(at:'before'|'after'){this.#fault=at;}
 holdNextReply(){let resume!:()=>void;this.#gate=new Promise<void>(resolve=>{resume=resolve;});this.#held=new Promise(resolve=>{this.#signal=resolve;});return resume;}
 replyHeld(){return this.#held;}
 corruptForTest(fn:(record:any)=>void){fn(this.#data);}
 rawForTest(){return structuredClone(this.#data);}
}
