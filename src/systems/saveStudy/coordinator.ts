import {SaveRepository} from './repository';
import type {DurableBatch,StudyState,CommitResult} from './types';
/** Session-local publication gate; repository remains the only durable authority. */
export class SaveCoordinator {
 #state:StudyState|null=null;#pending:DurableBatch|null=null;#generation=0;#publications=0;#events:string[]=[];#ready=false;
 constructor(private repo:SaveRepository,private lease:object){}
 async recover(){
  const generation=++this.#generation;this.#ready=false;
  const state=await this.repo.recover();
  if(generation===this.#generation){this.#state=state;this.#pending=null;this.#ready=true;}
  return structuredClone(state);
 }
 async commit(batch:DurableBatch):Promise<CommitResult>{
  if(!this.#ready)throw new Error('Recovery required before commit');
  if(this.#pending&&this.#pending!==batch)throw new Error('Another batch pending');
  if(!this.#state)throw new Error('Recover before commit');
  this.#pending=batch;const generation=this.#generation;
  const result=await this.repo.commitDurableBatch(batch,this.lease);
  if(result.kind==='committed'||result.kind==='replayed'){
   const latest=await this.repo.readLatest();
   if(generation===this.#generation&&this.#pending===batch&&this.repo.canWrite(this.lease)){
    if(this.#state.revision===batch.expectedRevision&&latest.state.revision===result.receipt.post.revision){
     this.#state=structuredClone(result.receipt.post);this.#publications++;this.#events.push(this.#state.carry.dead?'Death':'Committed');
    }
    // A stale receipt can confirm a commit, never install its old carry over a newer world.
    if(this.#state.revision===latest.state.revision)this.#pending=null;
   }
  }
  return result;
 }
 retry(){if(!this.#pending)throw new Error('No pending batch');return this.commit(this.#pending);}
 snapshot(){return structuredClone({state:this.#state,pending:this.#pending!==null,recoveryRequired:!this.#ready,generation:this.#generation,publications:this.#publications,events:this.#events});}
}
