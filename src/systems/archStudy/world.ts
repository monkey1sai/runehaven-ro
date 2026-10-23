import { ARCH } from '../../config/archStudy';
import { PvpCombat, type Command, type SkillDefinition } from '../pvp';
import { PvpFrameClock } from '../../ui/pvp-clock';
import { skillsFor, type StudyProfile } from './profile';
import { SpatialStudy, type Point } from './space';
import { InterruptCompanion, type PerceivedActor } from './companion';
import { projectStudyEvents } from './events';
import { SIX_PVP } from '../../config/sixStatPvp';
import { SixStatPolicy, sixSkillsFor, sixSkillId, sixTraits } from './sixStatPolicy';
interface StudyActor {id:string;profile:StudyProfile;team:number;position:Point}
type Input = (Command | {type:'move';actorId:string;direction:Point} | {type:'auto';actorId:string;targetId:string;enabled:boolean}) & {seq:number;atMs:number};
export class StudyWorld {
 #core:PvpCombat;#space:SpatialStudy;#actors:{id:string;profile:StudyProfile;team:number}[];
 #skills:SkillDefinition[];#clock=new PvpFrameClock();#frameElapsed=0;#nextStep:number=ARCH.stepMs;#sequence=0;
 #companion:InterruptCompanion|null=null;#moved=new Set<string>();
 #policy:SixStatPolicy|null=null;
 #auto=new Map<string,{targetId:string;due:number}>();
 constructor(config:{actors:StudyActor[];sixStats?:boolean;companion?:{actorId:string;requestAdvice:()=>Promise<unknown>}}){
  if(!Array.isArray(config.actors)||config.actors.length<2||config.actors.length>3||config.actors.some(a=>!Number.isSafeInteger(a.team)))throw new Error('Invalid study actors');
  this.#actors=config.actors.map(({id,profile,team})=>({id,profile,team}));
  this.#policy=config.sixStats?new SixStatPolicy(this.#actors):null;
  this.#skills=this.#actors.flatMap(a=>this.#policy?sixSkillsFor(a.id,a.profile):skillsFor(a.id,a.profile));
  this.#space=new SpatialStudy(config.actors);
  this.#core=new PvpCombat({actors:this.#actors.map(a=>({id:a.id,name:a.id,maxHealth:a.profile.quantities.health,maxResource:a.profile.job==='swordsman'?ARCH.rage:a.profile.quantities.mana})),skills:this.#skills,
   eligibility:(a,s,t)=>this.eligible(a,s,t),damagePolicy:this.#policy?(a,t,s,n)=>this.#policy!.resolve(a,t,s,n):undefined});
  if(config.companion){if(!this.#actors.some(a=>a.id===config.companion!.actorId&&a.profile.job==='swordsman'))throw new Error('Invalid companion');this.#companion=new InterruptCompanion(config.companion.actorId,config.companion.requestAdvice);}
 }
 private eligible(actorId:string,skillId:string,targetId:string):string|undefined {
  const a=this.#actors.find(x=>x.id===actorId),t=this.#actors.find(x=>x.id===targetId),s=this.#skills.find(x=>x.id===skillId);
  if(!a||!s||!s.id.startsWith(this.#policy?`${SIX_PVP.prefix}${actorId}/`:actorId+'/'))return 'book';if(s.castMs>0&&this.#moved.has(actorId))return 'moving';if(!t)return 'target';if(s.target==='self')return targetId===actorId?undefined:'target';
  if(a.team===t.team)return 'friendly';return this.#space.eligibility(actorId,targetId,s.name==='basic'?SIX_PVP.basicRange:a.profile.job==='swordsman'?ARCH.melee:ARCH.ranged);
 }
 submit(input:Input):{ok:boolean;reason?:string}{
  if(!input||!Number.isSafeInteger(input.seq)||input.seq!==this.#sequence+1||input.atMs!==this.#core.time)return {ok:false,reason:'sequence/time'};
  let result:{ok:boolean;reason?:string};
  if(input.type==='move'){const a=this.#core.snapshot(false).actors.find(a=>a.id===input.actorId);result={ok:!!a&&a.health>0&&this.#space.setDirection(input.actorId,input.direction)};}
  else if(input.type==='auto'){
   const a=this.#actors.find(a=>a.id===input.actorId),t=this.#actors.find(a=>a.id===input.targetId);
   const living=this.#core.snapshot(false).actors;
   result={ok:!!this.#policy&&typeof input.enabled==='boolean'&&!!a&&!!t&&a.team!==t.team&&living.some(x=>x.id===a.id&&x.health>0)&&(!input.enabled||living.some(x=>x.id===t.id&&x.health>0))};
   if(result.ok){if(!input.enabled)this.#auto.delete(input.actorId);else if(!this.#auto.has(input.actorId)||this.#auto.get(input.actorId)!.targetId!==input.targetId)this.#auto.set(input.actorId,{targetId:input.targetId,due:this.#core.time+sixTraits(a!.profile.derived).attackMs});}
  }
  else if(input.type==='cast'||input.type==='cancel')result=this.#core.execute(input);
  else result={ok:false,reason:'command'};
  if(result.ok)this.#sequence++;return result;
 }
 orderInterruptPriority(target:string){if(!this.#companion||!this.#actors.some(a=>a.id===target&&a.team!==this.#actors.find(x=>x.id===this.#companion!.actorId)!.team))throw new Error('Invalid player order');this.#companion.order(target);}
 perceive(observer:string):PerceivedActor[]{
  const own=this.#actors.find(a=>a.id===observer);if(!own)return [];
  return this.#core.snapshot(false).actors.filter(a=>a.id!==observer&&!this.#space.eligibility(observer,a.id,ARCH.ranged)).map(a=>({id:a.id,hostile:this.#actors.find(x=>x.id===a.id)!.team!==own.team,alive:a.health>0,
   cast:a.cast?{endsAt:a.cast.endsAt,interruptible:this.#skills.find(s=>s.id===a.cast!.skillId)!.interruptible}:null}));
 }
 advanceTo(time:number){
  let now=this.#core.time;
  if(!Number.isSafeInteger(time)||time<now||time>120000)throw new Error('Invalid study time');
  while(now<time){
   const casts=this.#core.snapshot(false).actors.flatMap(a=>a.cast?[a.cast.endsAt]:[]);
   const next=Math.min(time,this.#nextStep,...casts,...[...this.#auto.values()].map(a=>a.due));
   if(next===this.#nextStep){
    const actors=this.#core.snapshot(false).actors;
    this.#moved=new Set(this.#space.step(id=>{const a=actors.find(a=>a.id===id)!;return a.health>0&&!a.auras.some(x=>x.kind==='control'&&x.expiresAt>next);}));
    this.#nextStep+=ARCH.stepMs;
   }
   this.#core.advanceTo(next);this.#moved.clear();now=next;
   for(const actor of this.#actors){
    const auto=this.#auto.get(actor.id);if(!auto||auto.due>next)continue;
    const alive=this.#core.snapshot(false).actors;
    if(!alive.some(a=>a.id===actor.id&&a.health>0)||!alive.some(a=>a.id===auto.targetId&&a.health>0)){this.#auto.delete(actor.id);continue;}
    const hit=this.#core.execute({type:'cast',actorId:actor.id,skillId:sixSkillId(actor.id,'basic'),targetId:auto.targetId});
    auto.due=next+(hit.ok?sixTraits(actor.profile.derived).attackMs:SIX_PVP.blockedRetryMs);
   }
   if(this.#companion&&next%ARCH.btMs===0){const command=this.#companion.step(this.perceive(this.#companion.actorId),next);if(command){if(this.#policy&&command.type==='cast')command.skillId=sixSkillId(command.actorId,'interrupt');this.#core.execute(command);}}
  }
 }
 frame(timestamp:number){if(!Number.isFinite(timestamp)||timestamp<0)throw new Error('Invalid frame');this.#frameElapsed+=this.#clock.tick(timestamp);this.advanceTo(this.#frameElapsed);}
 get time(){return this.#core.time;}
 stopAutoAttacks(){this.#auto.clear();}
 get sequence(){return this.#sequence;}
 combatState(){return this.#core.snapshot(false);}
 snapshot(){const core=this.#core.snapshot();return {profile:this.#policy?SIX_PVP.profile:ARCH.profile,mode:this.#policy?SIX_PVP.mode:ARCH.mode,core,events:projectStudyEvents(core.events),...this.#space.snapshot(),profiles:this.#actors.map(a=>({id:a.id,team:a.team,profile:structuredClone(a.profile)})),sequence:this.#sequence,nextStep:this.#nextStep,companion:this.#companion?.snapshot()??null,rng:this.#policy?.snapshot()??{seed:ARCH.seed,combatCounter:0},...(this.#policy?{autoAttacks:Object.fromEntries([...this.#auto].map(([id,a])=>[id,{...a}]))}:{})};}
 adviceStatus(){return this.#companion?.adviceStatus()??'disabled';}
}
