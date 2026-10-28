import { calculateDerivedStats, getStatPointCost, getStatPointsGainedOnLevelUp } from '../combat/roFormula';
import { RO_JOBS } from '../../data/stats/jobs';
import type { RoBaseStats, RoDerivedStats } from '../../data/stats/types';
import { ARCH } from '../../config/archStudy';
import { DUEL_KITS } from '../../config/duel';
import { freezeProfile } from '../archStudy/profile';
import { sixCastMs, sixTraits } from '../archStudy/sixStatPolicy';
import { duelKit, type DuelSkill } from '../duel/kit';
export const GROWTH_VERSION = 'RH-UE-GROWTH-v1';
// Digest of actual source hashes, catalog bytes and manifest bytes; verified by exporter.
export const GROWTH_SOURCE_DIGEST = '04692ef1e680358792cb78ed19c39178213e9438465bd2a3d34dba40640f43a4';
export type GrowthJob = 'swordsman' | 'magician';
export type GrowthLevel = 10 | 15 | 20;
export interface GrowthProfile {
 job:GrowthJob; stats:RoBaseStats; baseLevel:GrowthLevel; jobLevel:10;
 rulesVersion:typeof GROWTH_VERSION; sourceDigest:typeof GROWTH_SOURCE_DIGEST;
 derived:RoDerivedStats; ledger:{budget:number;spent:number;remaining:number};
 quantities:{health:number;mana:number;physical:number;magical:number};
}
const keys=['str','agi','vit','int','dex','luk'] as const;
const issued=new WeakSet<GrowthProfile>();
const exact=(v:unknown,k:readonly string[]):v is Record<string,unknown> => !!v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
function deepFreeze<T>(v:T):T {if(v&&typeof v==='object'){Object.values(v).forEach(deepFreeze);Object.freeze(v);}return v;}
function map(n:number,base:number,added:number,scale:number,max:number,min=0):number {
 if(!Number.isSafeInteger(n)||n<min||n>max)throw new Error('Invalid profile quantity');return base+Math.floor(added*n/(n+scale));
}
export function freezeGrowthProfile(input:unknown):GrowthProfile {
 if(!exact(input,['job','stats','baseLevel','jobLevel'])||(input.job!=='swordsman'&&input.job!=='magician')||!exact(input.stats,keys)||typeof input.baseLevel!=='number'||!Number.isInteger(input.baseLevel)||![10,15,20].includes(input.baseLevel)||input.jobLevel!==10)throw new Error('Invalid growth profile');
 const stats={} as RoBaseStats;let spent=0,budget=ARCH.initialPoints;
 for(const key of keys){const n=input.stats[key];if(typeof n!=='number'||!Number.isInteger(n)||n<1||n>99)throw new Error('Invalid profile stat');stats[key]=n;for(let v=1;v<n;v++)spent+=getStatPointCost(v);}
 const baseLevel=input.baseLevel as GrowthLevel,job=input.job as GrowthJob;
 for(let level=2;level<=baseLevel;level++)budget+=getStatPointsGainedOnLevelUp(level);
 if(spent>budget)throw new Error('Invalid profile ledger');
 const derived=calculateDerivedStats({baseLv:baseLevel,jobLv:10,baseStats:stats,jobDef:RO_JOBS[job],equippedItems:[],cardLookup:{}});
 const physical=derived.statusAtk+derived.weaponAtk+derived.refineAtk+derived.cardAtkFlat;
 const sum=derived.matkMin+derived.matkMax;if(!Number.isSafeInteger(sum))throw new Error('Invalid profile MATK sum');
 const profile:GrowthProfile=deepFreeze({job,stats,baseLevel,jobLevel:10,rulesVersion:GROWTH_VERSION,sourceDigest:GROWTH_SOURCE_DIGEST,derived,ledger:{budget,spent,remaining:budget-spent},quantities:{health:map(derived.maxHp,2000,2000,1000,10000000,1),mana:map(derived.maxSp,10000,10000,100,1000000),physical:map(physical,200,100,200,1000000),magical:map(Math.floor(sum/2),200,100,200,1000000)}});
 issued.add(profile);return profile;
}
export function growthResourceMax(p:GrowthProfile):number {
 if(!issued.has(p))throw new Error('Unissued growth profile');return p.job==='swordsman'?1000:Math.floor(p.quantities.mana/16);
}
export function growthDuelKit(actor:string,p:GrowthProfile):DuelSkill[] {
 if(!issued.has(p))throw new Error('Unissued growth profile');
 const seed=freezeProfile({job:p.job,stats:{str:1,agi:1,vit:1,int:1,dex:1,luk:1}});
 const skills=duelKit(actor,seed),traits=sixTraits(p.derived);
 return skills.map(skill=>{
  const row=DUEL_KITS[p.job].find(k=>k.key===skill.key);
  const effects=skill.effects.map(effect=>{if(effect.type!=='damage')return effect;const quantity=skill.school.includes('physical')?'physical':'magical';const coefficient=effect.amount/seed.quantities[quantity];return {...effect,amount:p.quantities[quantity]*coefficient};});
  return {...skill,castMs:skill.key==='basic'?0:sixCastMs(row!.cast,traits.castHasteBp),cooldownMs:skill.key==='basic'?traits.attackMs:skill.cooldownMs,effects};
 });
}
