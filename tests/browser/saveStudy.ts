import {IDBStudyStore} from '../../src/systems/saveStudy/indexedDb';
import {acquireStudyWriter} from '../../src/systems/saveStudy/lease';
import {SaveRepository} from '../../src/systems/saveStudy/repository';
import {SaveCoordinator} from '../../src/systems/saveStudy/coordinator';
import {killBatch,consumeBatch,deathBatch} from '../fixtures/saveStudy';
const check=(condition:unknown,message:string)=>{if(!condition)throw new Error(message);};
let store:any,repo:SaveRepository,coordinator:SaveCoordinator,lease:any,name:string;
const api={
 async acquire(n:string){name=n;lease=await acquireStudyWriter(name);return {writer:!!lease,locks:!!navigator.locks,indexedDB:!!indexedDB};},
 async initialize(){check(lease,'No writer');store=await IDBStudyStore.open(name);repo=new SaveRepository(store);await repo.create(lease);coordinator=new SaveCoordinator(repo,lease);await coordinator.recover();return coordinator.snapshot();},
 async recoveryBarrier(){
  const recovery=coordinator.recover();let rejected=false;
  try{await coordinator.commit(killBatch(name));}catch(error){rejected=error instanceof Error&&error.message.includes('Recovery');}
  await recovery;const latest=await repo.readLatest();
  check(rejected&&latest.state.revision===0&&latest.receipts.length===0,'recovery must block a new batch before storage');
  return {rejected,latest,published:coordinator.snapshot()};
 },
 async commit(){const kill=await coordinator.commit(killBatch(name));check(kill.kind==='committed','kill commit');const potion=await coordinator.commit(consumeBatch(name));check(potion.kind==='committed','potion commit');return repo.readLatest();},
 async abortDeath(){const pending=coordinator.commit(deathBatch(name));store.close();const result=await pending;check(result.kind==='rejected','abort must be confirmed');return {result,published:coordinator.snapshot()};},
 async reopen(){store=await IDBStudyStore.open(name);repo=new SaveRepository(store);return repo.readLatest();},
 async replay(){return repo.commitDurableBatch(consumeBatch(name),lease);},
 async death(){const r=await repo.commitDurableBatch(deathBatch(name),lease);return {result:r,restored:await repo.recover()};},
 async release(){await lease?.release();return {writer:store?.owns(lease)??false};},
 async staleWrite(){return repo.commitDurableBatch(deathBatch(name),lease);},
 async readonly(){store=await IDBStudyStore.open(name);repo=new SaveRepository(store);return repo.readLatest();},
 async missingLocks(){Object.defineProperty(navigator,'locks',{value:undefined,configurable:true});return {writer:!!await acquireStudyWriter(name)};},
 show(result:unknown){document.querySelector('#result')!.textContent=JSON.stringify(result,null,2);},
};
Object.assign(window,{study:api});
