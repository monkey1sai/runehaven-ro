import { CLASS_CATALOG as C } from '../../config/classes';
import { getStatPointCost, getStatPointsGainedOnLevelUp } from '../combat/roFormula';
import { sixCastMs, sixTraits } from '../archStudy/sixStatPolicy';
import type { RoBaseStats, RoDerivedStats } from '../../data/stats/types';
import type { SkillDefinition } from '../pvp';
import type { ClassPolicy } from '../pvp/classRuntime';
export type ClassJob = keyof typeof C.jobs;
export type ClassLevel = 10 | 15 | 20;
export type ClassSkill = SkillDefinition & {key:string;hotkey:string;range:number};
interface ClassCombatProfile {
 derived:RoDerivedStats;
 quantities:{health:number;mana:number;physical:number;magical:number};resourcePolicy:ClassPolicy;
}
export interface ClassProfile extends ClassCombatProfile {
 job:ClassJob;stats:RoBaseStats;baseLevel:ClassLevel;jobLevel:10;rulesVersion:typeof C.version;sourceDigest:string;
 ledger:{budget:number;spent:number;remaining:number};
}
const issued=new WeakMap<ClassCombatProfile, ClassJob>();
const keys=['str','agi','vit','int','dex','luk'] as const;
const exact=(v:unknown,k:readonly string[]):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
function freeze<T>(v:T):T {if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;}
export function classAttackIntervalMs(job:ClassJob,{agi,dex}:Pick<RoBaseStats,'agi'|'dex'>):number {
 const delay=C.jobs[job].delay;
 return Math.max(200,delay-Math.trunc(delay*(4*agi+dex)/1000));
}
/** Naked class calculation: original class rows, existing RO six-stat formulas. No equipment or implicit bonuses. */
function derive(job:ClassJob,level:number,s:RoBaseStats,row:{hp:number;sp:number}):RoDerivedStats {
 const interval=classAttackIntervalMs(job,s);
 return {totalStats:{...s},bonusStats:{str:0,agi:0,vit:0,int:0,dex:0,luk:0},
 maxHp:Math.floor(row.hp*(1+s.vit*.01)),maxSp:Math.floor(row.sp*(1+s.int*.01)),
 statusAtk:s.str+Math.floor(s.str/10)**2+Math.floor(s.dex/5)+Math.floor(s.luk/5),
 weaponAtk:0,weaponLevel:0,refineAtk:0,cardAtkFlat:0,
 matkMin:s.int+Math.floor(s.int/7)**2,matkMax:s.int+Math.floor(s.int/5)**2,
 hardDef:0,softDef:s.vit,hardMdef:0,softMdef:s.int+Math.floor(s.vit/2),
 hit:level+s.dex,flee:level+s.agi,perfectDodge:(s.luk+10)/10,cri:(10+Math.floor(s.luk*10/3))/10,
 aspd:200-interval/20,attackIntervalMs:interval,castTimeReductionRatio:Math.min(1,s.dex/150),
 armorElement:'neutral',weaponElement:'neutral',splashAttackRadiusPx:0,raceDamageMods:{},sizeDamageMods:{},elementDamageMods:{}};
}
export function freezeClassProfile(input:unknown):ClassProfile {
 if(!exact(input,['job','stats','baseLevel','jobLevel'])||typeof input.job!=='string'||!Object.hasOwn(C.jobs,input.job)||!exact(input.stats,keys)||typeof input.baseLevel!=='number'||![10,15,20].includes(input.baseLevel)||input.jobLevel!==10)throw new Error('Invalid class profile');
 const stats={} as RoBaseStats;let spent=0,budget:number=C.initialPoints;
 for(const key of keys){const n=input.stats[key];if(typeof n!=='number'||!Number.isInteger(n)||n<1||n>99)throw new Error('Invalid class stat');stats[key]=n;for(let v=1;v<n;v++)spent+=getStatPointCost(v);}
 const job=input.job as ClassJob,baseLevel=input.baseLevel as ClassLevel;
 for(let lv=2;lv<=baseLevel;lv++)budget+=getStatPointsGainedOnLevelUp(lv);
 if(spent>budget)throw new Error('Invalid class ledger');
 const {derived,quantities,resourcePolicy}=combatProfile(job,baseLevel,stats,C.growth.stages[baseLevel][job]);
 const result:ClassProfile=freeze({job,stats,baseLevel,jobLevel:10,rulesVersion:C.version,sourceDigest:C.growth.sourceDigest,derived,ledger:{budget,spent,remaining:budget-spent},quantities,resourcePolicy});
 issued.set(result,job);
 return result;
}
function combatProfile(job:ClassJob,baseLevel:number,stats:RoBaseStats,row:{hp:number;sp:number}):ClassCombatProfile {
 const derived=derive(job,baseLevel,stats,row);
 const map=(n:number,b:number,a:number,k:number)=>b+Math.floor(a*n/(n+k));
 return {derived,quantities:{health:map(derived.maxHp,2000,2000,1000),mana:map(derived.maxSp,10000,10000,100),physical:map(derived.statusAtk,200,100,200),magical:map(Math.floor((derived.matkMin+derived.matkMax)/2),200,100,200)},resourcePolicy:{job,...C.jobs[job].resource}};
}
/** Combat projection of already validated adventure allocations and equipped bonuses. */
export function adventureClassProfile(job:ClassJob,baseLevel:number,stats:RoBaseStats):ClassCombatProfile {
 if(!Object.hasOwn(C.jobs,job)||!Number.isInteger(baseLevel)||baseLevel<1||baseLevel>C.baseLevel||
    !keys.every(key=>Number.isInteger(stats[key])&&stats[key]>=1&&stats[key]<=99))throw new Error('Invalid adventure class profile');
 const low=baseLevel<=15?10:15, high=baseLevel<=15?15:20;
 const from=C.growth.stages[low][job], to=C.growth.stages[high][job];
 const fraction=(baseLevel-low)/(high-low);
 const scale=baseLevel<10?0.8+0.2*(baseLevel-1)/9:1;
 const hp=Math.round((baseLevel<10?from.hp:from.hp+(to.hp-from.hp)*fraction)*scale);
 const sp=Math.round((baseLevel<10?from.sp:from.sp+(to.sp-from.sp)*fraction)*scale);
 const result=freeze(combatProfile(job,baseLevel,stats,{hp,sp}));
 issued.set(result,job);
 return result;
}
export function classKit(actor:string,p:ClassCombatProfile):ClassSkill[] {
 const job=issued.get(p);
 if(!job)throw new Error('Unissued class profile');
 if(!/^[a-z][a-z0-9_-]{0,31}$/.test(actor)||actor.endsWith('_pet'))throw new Error('Invalid principal actor');
 const traits=sixTraits(p.derived);
 return C.jobs[job].kit.map(row=>{
 const template=structuredClone(row.template) as unknown as ClassSkill;
 template.id='rh:duel/v1/'+actor+'/'+row.key;
 template.castMs=sixCastMs(row.baseCastMs,traits.castHasteBp);
 if(row.key==='basic')template.cooldownMs=traits.attackMs;
 template.effects=template.effects.map(effect=>{
 const e=effect as unknown as Record<string,unknown>;
 if(!Object.hasOwn(e,'quantity'))return effect;
 const {quantity,coefficient,...rest}=e;
 return {...rest,amount:p.quantities[quantity as keyof ClassProfile['quantities']]*(coefficient as number)} as unknown as SkillDefinition['effects'][number];
 });return template;
 });
}
export function classResourcePolicy(p:ClassCombatProfile):ClassPolicy {if(!issued.has(p))throw new Error('Unissued class profile');return p.resourcePolicy;}
