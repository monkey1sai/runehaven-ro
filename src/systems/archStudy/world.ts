import { ARCH } from '../../config/archStudy';
import { PvpCombat, type Command, type SkillDefinition } from '../pvp';
import { PvpFrameClock } from '../../ui/pvp-clock';
import { skillsFor, type StudyProfile } from './profile';
import { SpatialStudy, type Point } from './space';
import { InterruptCompanion, type PerceivedActor } from './companion';
import { projectStudyEvents } from './events';
interface StudyActor {id:string;profile:StudyProfile;team:number;position:Point}
type Input = (Command | {type:'move';actorId:string;direction:Point}) & {seq:number;atMs:number};
export class StudyWorld {
 #core:PvpCombat;#space:SpatialStudy;#actors:{id:string;profile:StudyProfile;team:number}[];
 #skills:SkillDefinition[];#clock=new PvpFrameClock();#frameElapsed=0;#nextStep:number=ARCH.stepMs;#sequence=0;
 #companion:InterruptCompanion|null=null;#moved=new Set<string>();
 constructor(config:{actors:StudyActor[];companion?:{actorId:string;requestAdvice:()=>Promise<unknown>}}){
  if(!Array.isArray(config.actors)||config.actors.length<2||config.actors.length>3||config.actors.some(a=>!Number.isSafeInteger(a.team)))throw new Error('Invalid study actors');
  this.#actors=config.actors.map(({id,profile,team})=>({id,profile,team}));
  this.#skills=this.#actors.flatMap(a=>skillsFor(a.id,a.profile));
  this.#space=new SpatialStudy(config.actors);
  this.#core=new PvpCombat({actors:this.#actors.map(a=>({id:a.id,name:a.id,maxHealth:a.profile.quantities.health,maxResource:a.profile.job==='swordsman'?ARCH.rage:a.profile.quantities.mana})),skills:this.#skills,
   eligibility:(a,s,t)=>this.eligible(a,s,t)});
  if(config.companion){if(!this.#actors.some(a=>a.id===config.companion!.actorId&&a.profile.job==='swordsman'))throw new Error('Invalid companion');this.#companion=new InterruptCompanion(config.companion.actorId,config.companion.requestAdvice);}
 }
 private eligible(actorId:string,skillId:string,targetId:string):string|undefined {
  const a=this.#actors.find(x=>x.id===actorId),t=this.#actors.find(x=>x.id===targetId),s=this.#skills.find(x=>x.id===skillId);
  if(!a||!s||!s.id.startsWith(actorId+'/'))return 'book';if(s.castMs>0&&this.#moved.has(actorId))return 'moving';if(!t)return 'target';if(s.target==='self')return targetId===actorId?undefined:'target';
  if(a.team===t.team)return 'friendly';return this.#space.eligibility(actorId,targetId,a.profile.job==='swordsman'?ARCH.melee:ARCH.ranged);
 }
 submit(input:Input):{ok:boolean;reason?:string}{
  if(!input||!Number.isSafeInteger(input.seq)||input.seq!==this.#sequence+1||input.atMs!==this.#core.snapshot().now)return {ok:false,reason:'sequence/time'};
  let result:{ok:boolean;reason?:string};
  if(input.type==='move'){const a=this.#core.snapshot().actors.find(a=>a.id===input.actorId);result={ok:!!a&&a.health>0&&this.#space.setDirection(input.actorId,input.direction)};}
  else if(input.type==='cast'||input.type==='cancel')result=this.#core.execute(input);
  else result={ok:false,reason:'command'};
  if(result.ok)this.#sequence++;return result;
 }
 orderInterruptPriority(target:string){if(!this.#companion||!this.#actors.some(a=>a.id===target&&a.team!==this.#actors.find(x=>x.id===this.#companion!.actorId)!.team))throw new Error('Invalid player order');this.#companion.order(target);}
 perceive(observer:string):PerceivedActor[]{
  const own=this.#actors.find(a=>a.id===observer);if(!own)return [];
  return this.#core.snapshot().actors.filter(a=>a.id!==observer&&!this.#space.eligibility(observer,a.id,ARCH.ranged)).map(a=>({id:a.id,hostile:this.#actors.find(x=>x.id===a.id)!.team!==own.team,alive:a.health>0,
   cast:a.cast?{endsAt:a.cast.endsAt,interruptible:this.#skills.find(s=>s.id===a.cast!.skillId)!.interruptible}:null}));
 }
 advanceTo(time:number){
  let now=this.#core.snapshot().now;
  if(!Number.isSafeInteger(time)||time<now||time>120000)throw new Error('Invalid study time');
  while(now<time){
   const casts=this.#core.snapshot().actors.flatMap(a=>a.cast?[a.cast.endsAt]:[]);
   const next=Math.min(time,this.#nextStep,...casts);
   if(next===this.#nextStep){
    const actors=this.#core.snapshot().actors;
    this.#moved=new Set(this.#space.step(id=>{const a=actors.find(a=>a.id===id)!;return a.health>0&&!a.auras.some(x=>x.kind==='control'&&x.expiresAt>next);}));
    this.#nextStep+=ARCH.stepMs;
   }
   this.#core.advanceTo(next);this.#moved.clear();now=next;
   if(this.#companion&&next%ARCH.btMs===0){const command=this.#companion.step(this.perceive(this.#companion.actorId),next);if(command)this.#core.execute(command);}
  }
 }
 frame(timestamp:number){if(!Number.isFinite(timestamp)||timestamp<0)throw new Error('Invalid frame');this.#frameElapsed+=this.#clock.tick(timestamp);this.advanceTo(this.#frameElapsed);}
 snapshot(){const core=this.#core.snapshot();return {profile:ARCH.profile,mode:ARCH.mode,core,events:projectStudyEvents(core.events),...this.#space.snapshot(),profiles:this.#actors.map(a=>({id:a.id,team:a.team,profile:structuredClone(a.profile)})),sequence:this.#sequence,nextStep:this.#nextStep,companion:this.#companion?.snapshot()??null,rng:{seed:ARCH.seed,combatCounter:0}};}
 adviceStatus(){return this.#companion?.adviceStatus()??'disabled';}
}
