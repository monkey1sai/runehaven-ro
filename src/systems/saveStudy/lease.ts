import { SAVE_SCHEMA } from './types';
export interface StudyWriterLease { release():Promise<void> }
interface LeaseState {name:string;active:boolean;listeners:Set<()=>void>}
const leases=new WeakMap<object,LeaseState>();
export function validStudyLease(token:object,name:string){const s=token&&leases.get(token);return !!s&&s.active&&s.name===name;}
export function onStudyLeaseEnd(token:object,fn:()=>void){const s=leases.get(token);if(!s?.active)throw new Error('LEASE');s.listeners.add(fn);return ()=>s.listeners.delete(fn);}
export function validStudyName(name:string){return typeof name==='string'&&name.startsWith(SAVE_SCHEMA+'/')&&/^[A-Za-z0-9:/_-]{1,160}$/.test(name);}
/** No fallback writer. A granted lock is held for the lifetime of this private capability. */
export async function acquireStudyWriter(name:string):Promise<StudyWriterLease|null>{
 if(!validStudyName(name))throw new Error('Invalid study namespace');
 if(typeof navigator==='undefined'||!navigator.locks)return null;
 return new Promise(resolve=>{
  const finished=navigator.locks.request(name,{mode:'exclusive',ifAvailable:true},async lock=>{
   if(!lock){resolve(null);return;}
   let end!:()=>void;const held=new Promise<void>(r=>{end=r;});
   const state:LeaseState={name,active:true,listeners:new Set()};
   const onPageHide=()=>{void lease.release();};
   const lease:StudyWriterLease=Object.freeze({release:()=>{
    if(state.active){state.active=false;for(const listener of state.listeners)listener();state.listeners.clear();globalThis.removeEventListener?.('pagehide',onPageHide);end();}
    return finished.then(()=>{});
   }});
   leases.set(lease,state);globalThis.addEventListener?.('pagehide',onPageHide,{once:true});resolve(lease);await held;
  });
  void finished.catch(()=>resolve(null));
 });
}
