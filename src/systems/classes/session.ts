import { freezeClassProfile,classKit,type ClassProfile,type ClassSkill } from './profile';
import { freezeGrowthProfile,growthDuelKit,growthResourceMax,type GrowthProfile } from '../growthStudy/profile';
import { PvpCombat,type ActorSnapshot,type DamageResolution } from '../pvp';
import { CLASS_VERSION } from '../pvp/classRuntime';
import { sixTraits } from '../archStudy/sixStatPolicy';
import { attackV2,type AttackRules } from '../duel/attackV2';
export interface ClassGeometry {
 eligibility(actor:string,skill:ClassSkill,target:string,at:number):string|undefined;
 front(actor:string,target:string):boolean;
}
/** Deterministic rule/session adapter. Geometry is supplied by the owning arena; no fixture bypass in product callers. */
export class ClassSession {
 readonly core:PvpCombat;readonly profiles:{player:ClassProfile;enemy:GrowthProfile};
 readonly books:{player:ClassSkill[];enemy:ClassSkill[]};
 private state=1;private counter=0;
 constructor(player:ClassProfile,enemy:GrowthProfile,rules:AttackRules,geometry:ClassGeometry){
  const reissue=<T extends ClassProfile|GrowthProfile>(p:T,f:(v:unknown)=>T)=>{const fresh=f({job:p.job,stats:p.stats,baseLevel:p.baseLevel,jobLevel:p.jobLevel});if(JSON.stringify(fresh)!==JSON.stringify(p))throw new Error('Unverified session profile');return fresh;};
  this.profiles={player:reissue(player,freezeClassProfile),enemy:reissue(enemy,freezeGrowthProfile)};
  this.books={player:classKit('player',this.profiles.player),enemy:growthDuelKit('enemy',this.profiles.enemy)};
  const policy=this.profiles.player.resourcePolicy,max=growthResourceMax(this.profiles.enemy);
  this.core=new PvpCombat({rulesVersion:CLASS_VERSION,actors:[{id:'player',name:'player',maxHealth:player.quantities.health,maxResource:policy.max,classPolicy:policy},{id:'enemy',name:'enemy',maxHealth:enemy.quantities.health,maxResource:max,classPolicy:{job:'legacy',kind:'legacy',initial:max,max,regenPerSecond:0,secondaryMax:0}}],skills:[...this.books.player,...this.books.enemy],
  eligibility:(a,s,t,at)=>{const actor=this.core?.snapshot(false).actors.find(x=>x.id===a);const skill=actor?.pet?{id:s,key:'basic',range:actor.pet.range,target:'enemy',castMs:0} as ClassSkill:this.books[a as 'player'|'enemy']?.find(x=>x.id===s);if(!skill)return 'skill-owner';return geometry.eligibility(a,skill,t,at);},
  classDamagePolicy:(a,t,s,n,context)=>{
   const actors=this.core.snapshot(false).actors,attacker=actors.find(x=>x.id===a)!,target=actors.find(x=>x.id===t)!;
   const owner=(x:ActorSnapshot)=>x.pet?.ownerId??x.id;
   const ap=this.profiles[owner(attacker) as 'player'|'enemy'],tp=this.profiles[owner(target) as 'player'|'enemy'];
   if(!ap||!tp)throw new Error('Unmapped class damage');
   const skill=this.books[owner(attacker) as 'player'|'enemy'].find(x=>x.id===s);
   if(!skill&&!attacker.pet)throw new Error('Unmapped class skill');
   const physical=context?.kind?context.kind==='physical':(skill?.school.includes('physical')??true),traits=sixTraits(tp.derived);
   const reduction=physical?traits.physicalReductionBp:traits.magicalReductionBp;
   if(context?.periodic)return {amount:n*(1-reduction/10000),outcome:'hit'};
   const d=ap.derived,q=tp.derived;
   const result=attackV2({amount:n,hit:d.hit,flee:q.flee,dex:q.totalStats.dex,cri:d.cri,luk:q.totalStats.luk,reductionBp:reduction,physical,basic:!!attacker.pet||skill?.key==='basic',controlled:target.auras.some(x=>x.kind==='control'),casting:!!target.cast,sword:tp.job==='swordsman'||tp.job==='barbarian'||tp.job==='paladin',front:geometry.front(a,t)},rules,this.roll(),this.roll());
   return {amount:result.amount,outcome:result.outcome as DamageResolution['outcome']};
  }});
 }
 private roll(){this.state=(Math.imul(this.state,1664525)+1013904223)>>>0;this.counter++;return Math.floor(this.state/4294967296*10000);}
 snapshot(){return {profiles:this.profiles,core:this.core.snapshot(),rng:{seed:1,combatCounter:this.counter,state:this.state,algorithm:'lcg32-v1'}};}
}
