import { calculateDerivedStats, getStatPointCost, getStatPointsGainedOnLevelUp } from '../combat/roFormula';
import { RO_JOBS } from '../../data/stats/jobs';
import type { RoBaseStats, RoDerivedStats } from '../../data/stats/types';
import type { SkillDefinition } from '../pvp';
import { ARCH, STUDY_SKILLS as K } from '../../config/archStudy';
export interface StudyProfile {
 job:'swordsman'|'magician'; stats:RoBaseStats; derived:RoDerivedStats;
 ledger:{budget:number;spent:number;remaining:number};
 quantities:{health:number;mana:number;physical:number;magical:number};
}
const issued=new WeakSet<StudyProfile>();
const statKeys=['str','agi','vit','int','dex','luk'] as const;
function exact(v:unknown,keys:readonly string[]):v is Record<string,unknown>{
 return !!v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
}
function freeze<T>(v:T):T { if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v; }
function map(n:number,base:number,added:number,k:number,max:number,min=0){
 if(!Number.isSafeInteger(n)||n<min||n>max)throw new Error('Invalid profile quantity');
 return base+Math.floor(added*n/(n+k));
}
export function freezeProfile(input:unknown):StudyProfile {
 if(!exact(input,['job','stats'])||typeof input.job!=='string'||!['swordsman','magician'].includes(input.job)||!exact(input.stats,statKeys))throw new Error('Invalid study profile');
 const stats={} as RoBaseStats;let spent=0,budget=ARCH.initialPoints;
 for(const key of statKeys){const n=input.stats[key];if(typeof n!=='number'||!Number.isInteger(n)||n<1||n>99)throw new Error('Invalid profile stat');stats[key]=n;for(let v=1;v<n;v++)spent+=getStatPointCost(v);}
 for(let lv=2;lv<=ARCH.baseLevel;lv++)budget+=getStatPointsGainedOnLevelUp(lv);
 if(spent>budget)throw new Error('Invalid profile ledger');
 const job=input.job as StudyProfile['job'];
 const derived=calculateDerivedStats({baseLv:ARCH.baseLevel,jobLv:ARCH.jobLevel,baseStats:stats,jobDef:RO_JOBS[job],equippedItems:[],cardLookup:{}});
 const p=derived.statusAtk+derived.weaponAtk+derived.refineAtk+derived.cardAtkFlat;
 const sum=derived.matkMin+derived.matkMax;
 if(!Number.isSafeInteger(sum))throw new Error('Invalid profile MATK sum');
 const result=freeze({job,stats,derived,ledger:{budget,spent,remaining:budget-spent},quantities:{
  health:map(derived.maxHp,2000,2000,1000,10000000,1),mana:map(derived.maxSp,10000,10000,100,1000000),
  physical:map(p,200,100,200,1000000),magical:map(Math.floor(sum/2),200,100,200,1000000),
 }});issued.add(result);return result;
}
export function skillsFor(actorId:string,profile:StudyProfile):SkillDefinition[]{
 if(!issued.has(profile))throw new Error('Unissued study profile');
 if(!/^[a-z][a-z0-9_-]{0,31}$/.test(actorId))throw new Error('Invalid actor');
 const make=(key:string,k:{school:string;castMs:number;gcdMs:number;cooldownMs:number;cost:number},effects:SkillDefinition['effects'],self=false):SkillDefinition=>({
  id:actorId+'/'+key,name:key,target:self?'self':'enemy',school:[k.school],castMs:k.castMs,gcdMs:k.gcdMs,cooldownMs:k.cooldownMs,cost:k.cost,
  prevention:profile.job==='magician'?'silence':'none',interruptible:k.castMs>0,usableWhileCasting:self,effects});
 const guard=profile.job==='swordsman'?K.swordGuard:K.mageGuard;
 const skills=profile.job==='swordsman'?[
  make('break',K.break,[{type:'damage',amount:profile.quantities.physical*K.break.coefficient}]),
  make('interrupt',K.interrupt,[{type:'interrupt',lockMs:K.interrupt.lockMs}]),
 ]:[make('frost',K.frost,[{type:'damage',amount:profile.quantities.magical*K.frost.coefficient}]),
    make('fire',K.fire,[{type:'damage',amount:profile.quantities.magical*K.fire.coefficient}])];
 skills.push(make('guard',guard,[{type:'modifier',kind:'defense',multiplier:guard.multiplier,durationMs:guard.durationMs}],true));return skills;
}
