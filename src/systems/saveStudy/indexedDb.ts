import {StoreAbort,type AtomicStudyStore,type SaveRecord} from './types';
import {validStudyLease,onStudyLeaseEnd,validStudyName} from './lease';
/** One versioned envelope, assets/receipts/carry in the same native readwrite transaction. */
export class IDBStudyStore implements AtomicStudyStore {
 #transactions=new Set<IDBTransaction>();#closed=false;
 private constructor(readonly name:string,private db:IDBDatabase){db.onversionchange=()=>this.close();}
 static async open(name:string):Promise<IDBStudyStore>{
  if(!validStudyName(name))throw new Error('Invalid study namespace');
  return new Promise((resolve,reject)=>{const request=indexedDB.open(name,1);
   request.onupgradeneeded=()=>{request.result.createObjectStore('envelope');};
   request.onerror=()=>reject(request.error);request.onblocked=()=>reject(new Error('Study database blocked'));
   request.onsuccess=()=>resolve(new IDBStudyStore(name,request.result));
  });
 }
 owns(lease:object){return !this.#closed&&validStudyLease(lease,this.name);}
 read():Promise<unknown>{
  if(this.#closed)return Promise.reject(new Error('Store closed'));
  return new Promise((resolve,reject)=>{const tx=this.db.transaction('envelope','readonly');this.#transactions.add(tx);let value:unknown;
   const req=tx.objectStore('envelope').get('save');req.onsuccess=()=>{value=req.result??null;};
   tx.oncomplete=()=>{this.#transactions.delete(tx);resolve(value);};tx.onabort=()=>{this.#transactions.delete(tx);reject(new StoreAbort('Read aborted'));};
  });
 }
 transact<T>(lease:object,update:(current:unknown)=>{next?:SaveRecord;result:T}):Promise<T>{
  if(!this.owns(lease))return Promise.reject(new StoreAbort('LEASE'));
  return new Promise((resolve,reject)=>{
   const tx=this.db.transaction('envelope','readwrite');this.#transactions.add(tx);let result:T;
   const abort=()=>{try{tx.abort();}catch{/* already terminal; completion remains authoritative */}};
   const unsubscribe=onStudyLeaseEnd(lease,abort);
   const finish=()=>{unsubscribe();this.#transactions.delete(tx);};
   tx.oncomplete=()=>{finish();resolve(result);};tx.onabort=()=>{finish();reject(new StoreAbort(tx.error?.message??'Transaction aborted'));};
   const request=tx.objectStore('envelope').get('save');
   request.onsuccess=()=>{try{if(!this.owns(lease))throw new Error('LEASE');const out=update(request.result??null);result=out.result;if(out.next!==undefined)tx.objectStore('envelope').put(out.next,'save');}catch{abort();}};
  });
 }
 close(){this.#closed=true;for(const tx of this.#transactions){try{tx.abort();}catch{/* transaction may already have committed */}}this.db.close();}
}
