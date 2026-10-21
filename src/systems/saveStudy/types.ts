export const SAVE_SCHEMA='rh:save-study/v1';
export interface Carry {revision:number;hp:number;mana:number;guardRemainingMs:number;itemRemainingMs:number;dead:boolean}
export interface StudyState {revision:number;checkpoint:{revision:number;hp:number;mana:number};assets:{xp:number;currency:string;potions:number;items:string[];tombstones:string[]};carry:Carry}
export interface DurableBatch {saveId:string;mutationId:string;rootId:string;expectedRevision:number;post:StudyState}
export interface Receipt {mutationId:string;rootId:string;payload:string;post:StudyState}
export interface SaveRecord {schema:typeof SAVE_SCHEMA;saveId:string;state:StudyState;receipts:Receipt[]}
export type CommitResult={kind:'committed'|'replayed';receipt:Receipt}|{kind:'rejected';code:string}|{kind:'outcome-unknown'};
export interface AtomicStudyStore {
 readonly name:string;owns(lease:object):boolean;read():Promise<unknown>;
 transact<T>(lease:object,update:(current:unknown)=>{next?:SaveRecord;result:T}):Promise<T>;
}
export class StoreAbort extends Error {}
export const initialState=():StudyState=>({revision:0,checkpoint:{revision:0,hp:1000,mana:500},assets:{xp:0,currency:'0',potions:1,items:[],tombstones:[]},carry:{revision:0,hp:1000,mana:500,guardRemainingMs:0,itemRemainingMs:0,dead:false}});
