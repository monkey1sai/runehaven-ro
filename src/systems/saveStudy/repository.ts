import {SAVE_SCHEMA,StoreAbort,initialState,type AtomicStudyStore,type StudyState,type DurableBatch,type SaveRecord,type Receipt,type CommitResult} from './types';
const issued=new WeakSet<DurableBatch>();
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9:/_-]{0,159}$/.test(v);
const int=(v:unknown,max=1000000):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=max;
function exact(v:unknown,keys:string[]):v is Record<string,any>{return !!v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));}
function need(ok:unknown):asserts ok{if(!ok)throw new Error('Invalid study save');}
function list(v:unknown){return Array.isArray(v)&&v.length<=64&&v.every(id)&&new Set(v).size===v.length;}
function state(v:unknown):asserts v is StudyState {
 need(exact(v,['revision','checkpoint','assets','carry'])&&int(v.revision));
 const {checkpoint:c,assets:a,carry:r}=v;
 need(exact(c,['revision','hp','mana'])&&int(c.revision)&&c.revision<=v.revision&&int(c.hp,1000)&&int(c.mana,500));
 need(exact(a,['xp','currency','potions','items','tombstones'])&&int(a.xp)&&int(a.potions,20)&&typeof a.currency==='string'&&/^(0|[1-9][0-9]{0,18})$/.test(a.currency)&&BigInt(a.currency)<=9223372036854775807n&&list(a.items)&&list(a.tombstones));
 need(exact(r,['revision','hp','mana','guardRemainingMs','itemRemainingMs','dead'])&&r.revision===v.revision&&int(r.hp,1000)&&int(r.mana,500)&&int(r.guardRemainingMs)&&int(r.itemRemainingMs)&&typeof r.dead==='boolean'&&r.dead===(r.hp===0));
}
function canonical(v:any):string {if(v===null||typeof v!=='object')return JSON.stringify(v);if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';}
function deepFreeze<T>(v:T):T {if(v&&typeof v==='object'){Object.values(v).forEach(deepFreeze);Object.freeze(v);}return v;}
const payload=(batch:DurableBatch)=>canonical({schema:SAVE_SCHEMA,saveId:batch.saveId,rootId:batch.rootId,post:batch.post});
export function prepareBatch(input:unknown):DurableBatch {
 need(exact(input,['saveId','mutationId','rootId','expectedRevision','post'])&&id(input.saveId)&&input.saveId.startsWith(SAVE_SCHEMA+'/')&&id(input.mutationId)&&id(input.rootId)&&int(input.expectedRevision));state(input.post);
 need(input.post.revision===input.expectedRevision+1);
 const b=deepFreeze(structuredClone(input) as DurableBatch);issued.add(b);return b;
}
function record(v:unknown,name:string):asserts v is SaveRecord {
 need(exact(v,['schema','saveId','state','receipts'])&&v.schema===SAVE_SCHEMA&&v.saveId===name);state(v.state);
 need(Array.isArray(v.receipts)&&v.receipts.length<=64);
 const ids=new Set<string>(),roots=new Set<string>();
 for(const r of v.receipts){need(exact(r,['mutationId','rootId','payload','post'])&&id(r.mutationId)&&id(r.rootId)&&!ids.has(r.mutationId)&&!roots.has(r.rootId)&&typeof r.payload==='string'&&r.payload.length<=8192);state(r.post);
  need(r.post.revision>0&&r.post.revision<=v.state.revision&&r.payload===canonical({schema:SAVE_SCHEMA,saveId:name,rootId:r.rootId,post:r.post}));ids.add(r.mutationId);roots.add(r.rootId);
 }
 need(v.receipts.length===v.state.revision&&v.receipts.every((r:Receipt,i:number)=>r.post.revision===i+1));
 if(v.state.revision>0)need(canonical(v.receipts.at(-1).post)===canonical(v.state));
}
export class SaveRepository {
 constructor(private store:AtomicStudyStore){need(id(store.name)&&store.name.startsWith(SAVE_SCHEMA+'/'));}
 canWrite(lease:object){return this.store.owns(lease);}
 async create(lease:object){if(!this.canWrite(lease))throw new Error('LEASE');return this.store.transact(lease,current=>{
  if(current!==null){record(current,this.store.name);return {result:structuredClone(current)};}
  const next:SaveRecord={schema:SAVE_SCHEMA,saveId:this.store.name,state:initialState(),receipts:[]};return {next,result:structuredClone(next)};
 });}
 async readLatest():Promise<SaveRecord>{const value=await this.store.read();record(value,this.store.name);return structuredClone(value);}
 async recover():Promise<StudyState>{return (await this.readLatest()).state;}
 async commitDurableBatch(batch:DurableBatch,lease:object):Promise<CommitResult>{
  if(!this.canWrite(lease))return {kind:'rejected',code:'LEASE'};
  if(!issued.has(batch)||batch.saveId!==this.store.name)return {kind:'rejected',code:'BATCH'};
  try{return await this.store.transact<CommitResult>(lease,current=>{
   if(!this.canWrite(lease))return {result:{kind:'rejected',code:'LEASE'}};record(current,this.store.name);
   const old=current.receipts.find(r=>r.mutationId===batch.mutationId),fingerprint=payload(batch);
   if(old)return {result:old.payload===fingerprint?{kind:'replayed',receipt:structuredClone(old)}:{kind:'rejected',code:'MUTATION_CONFLICT'}};
   if(current.receipts.some(r=>r.rootId===batch.rootId))return {result:{kind:'rejected',code:'ROOT_CONFLICT'}};
   if(current.state.revision!==batch.expectedRevision)return {result:{kind:'rejected',code:'REVISION'}};
   if(current.receipts.length===64)return {result:{kind:'rejected',code:'CAPACITY'}};
   // This experiment has no salvage/currency spending; keep already committed identities.
   if(current.state.assets.items.some(id=>!batch.post.assets.items.includes(id))||current.state.assets.tombstones.some(id=>!batch.post.assets.tombstones.includes(id))||batch.post.assets.xp<current.state.assets.xp)return {result:{kind:'rejected',code:'STATE'}};
   const receipt:Receipt={mutationId:batch.mutationId,rootId:batch.rootId,payload:fingerprint,post:structuredClone(batch.post)};
   const next:SaveRecord={schema:SAVE_SCHEMA,saveId:this.store.name,state:structuredClone(batch.post),receipts:[...current.receipts,receipt]};record(next,this.store.name);
   return {next,result:{kind:'committed',receipt:structuredClone(receipt)}};
  });}catch(error){return error instanceof StoreAbort?{kind:'rejected',code:'STORE_ABORT'}:{kind:'outcome-unknown'};}
 }
}
