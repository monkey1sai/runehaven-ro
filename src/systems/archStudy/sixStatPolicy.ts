import { SIX_PVP as K } from '../../config/sixStatPvp';
import type { RoDerivedStats } from '../../data/stats/types';
import type { DamageResolution, SkillDefinition } from '../pvp';
import { skillsFor, type StudyProfile } from './profile';

const bounded = (n:number) => {
  if (!Number.isFinite(n) || n < 0 || n > 1000000) throw new Error('Invalid six-stat mapping input');
  return n;
};
const clamp = (n:number,lo:number,hi:number) => Math.min(hi,Math.max(lo,n));
export function sixTraits(d:RoDerivedStats) {
  const agi=bounded(d.totalStats.agi),dex=bounded(d.totalStats.dex);
  const reduction=(r:number)=>Math.floor(K.reductionBp*bounded(r)/(r+K.defenseScale));
  return {
    attackMs: Math.max(K.attackFloorMs,Math.floor(K.baseAttackMs*10000/(10000+Math.floor(K.agiHasteBp*agi/(agi+K.hasteScale))))),
    castHasteBp: Math.floor(K.dexHasteBp*dex/(dex+K.hasteScale)),
    physicalReductionBp: reduction(d.hardDef+d.softDef),
    magicalReductionBp: reduction(d.hardMdef+d.softMdef),
  };
}
export function sixCastMs(base:number,hasteBp:number) {
  if (!Number.isSafeInteger(base) || base < 0 || base > 120000 || !Number.isSafeInteger(hasteBp) || hasteBp < 0 || hasteBp > K.dexHasteBp) throw new Error('Invalid six-stat cast');
  return base===0?0:Math.max(K.castFloorMs,Math.floor(base*10000/(10000+hasteBp)));
}
export function basicChances(a:RoDerivedStats,t:RoDerivedStats) {
  return {
    hitBp: clamp(K.hitBaseBp+K.hitPerPointBp*(bounded(a.hit)-bounded(t.flee)),K.hitMinBp,K.hitMaxBp),
    critBp: clamp(Math.round(100*(bounded(a.cri)-K.targetLukSuppression*bounded(t.totalStats.luk))),0,K.critMaxBp),
  };
}
export const sixSkillId=(actor:string,key:string)=>`${K.prefix}${actor}/${key}`;
export function sixSkillsFor(actor:string,p:StudyProfile):SkillDefinition[] {
  const traits=sixTraits(p.derived);
  // skillsFor verifies the issued, deeply frozen legal profile.
  return [...skillsFor(actor,p).map(s=>({...s,id:sixSkillId(actor,s.name),castMs:sixCastMs(s.castMs,traits.castHasteBp)})),{
    id:sixSkillId(actor,'basic'),name:'basic',target:'enemy',school:['physical'],castMs:0,gcdMs:0,
    cooldownMs:traits.attackMs,cost:0,prevention:'none',interruptible:false,
    effects:[{type:'damage',amount:p.quantities.physical*K.basicCoefficient}],
  }];
}
/** Replay-only LCG32 v1. Only whitelisted successful basic launches draw. */
export class SixStatPolicy {
  private state:number=K.seed;
  private counter=0;
  private profiles:Map<string,StudyProfile>;
  private damageSkills=new Map<string,{basic:boolean;physical:boolean}>();
  constructor(actors:readonly {id:string;profile:StudyProfile}[]) {
    this.profiles=new Map(actors.map(a=>[a.id,a.profile]));
    for(const a of actors) for(const s of sixSkillsFor(a.id,a.profile)) if(s.effects.some(e=>e.type==='damage'))
      this.damageSkills.set(s.id,{basic:s.name==='basic',physical:s.school.includes('physical')});
  }
  private roll() {
    this.state=(Math.imul(this.state,1664525)+1013904223)>>>0;this.counter++;
    return Math.floor(this.state/4294967296*10000);
  }
  resolve(actorId:string,targetId:string,skillId:string,amount:number):DamageResolution {
    const skill=this.damageSkills.get(skillId),a=this.profiles.get(actorId),t=this.profiles.get(targetId);
    if(!skill||!a||!t||!skillId.startsWith(`${K.prefix}${actorId}/`))throw new Error('Unmapped damage');
    let outcome:DamageResolution['outcome']='hit';
    if(skill.basic){
      const chance=basicChances(a.derived,t.derived);
      if(this.roll()>=chance.hitBp)return {amount:0,outcome:'miss'};
      if(this.roll()<chance.critBp)outcome='critical';
    }
    const traits=sixTraits(t.derived),reduction=skill.physical?traits.physicalReductionBp:traits.magicalReductionBp;
    return {amount:amount*(1-reduction/10000)*(outcome==='critical'?K.critMultiplier:1),outcome};
  }
  snapshot(){return {seed:K.seed,combatCounter:this.counter,state:this.state,algorithm:'lcg32-v1'};}
}
