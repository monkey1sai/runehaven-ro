import { DUEL, type AIStyle, type DuelKey } from '../../config/duel';
import { PvpCombat, type CombatEvent } from '../pvp';
import { SpatialStudy, type Point } from '../archStudy/space';
import type { StudyProfile } from '../archStudy/profile';
import { SixStatPolicy, sixSkillId, sixTraits } from '../archStudy/sixStatPolicy';
import { DuelAI, frozen, toward, type DuelAction, type Perception, type Decision } from './ai';
import { duelKit, resourceMax, type DuelSkill } from './kit';
export type DuelActor='player'|'enemy';
export type Outcome={ok:boolean;reason?:string};
export class DuelWorld {
 private core:PvpCombat;private space:SpatialStudy;private policy:SixStatPolicy;
 private books:Record<DuelActor,DuelSkill[]>;private profiles:Record<DuelActor,StudyProfile>;
 private ai:Partial<Record<DuelActor,DuelAI>>={};private traces:Partial<Record<DuelActor,Decision&{result:Outcome}>>={};
 private facing:Record<DuelActor,Point>={player:[1,0],enemy:[-1,0]};
 private moveStops:Partial<Record<DuelActor,{point:Point;direction:Point}>>={};
 private auto:Record<DuelActor,{enabled:boolean;next:number|null}>={player:{enabled:false,next:null},enemy:{enabled:false,next:null}};
 private actions:CombatEvent[]=[];private nextMove=20;private nextAI=100;
 constructor(config:{player:StudyProfile;enemy:StudyProfile;enemyAI:AIStyle|null;playerAI?:AIStyle;positions?:Record<DuelActor,Point>}){
  this.profiles={player:config.player,enemy:config.enemy};
  this.books={player:duelKit('player',config.player),enemy:duelKit('enemy',config.enemy)};
  this.space=new SpatialStudy((['player','enemy'] as const).map(id=>({id,position:[...(config.positions??DUEL.spawn)[id]] as Point})));
  const actors=(['player','enemy'] as const).map(id=>({id,profile:this.profiles[id]}));
  this.policy=new SixStatPolicy(actors);
  // Exact whitelist, not prefix rewriting: only these four six-stat damage skills exist.
  const damageMap=new Map<string,string>();
  for(const id of ['player','enemy'] as const)for(const s of this.books[id])if(['break','frost','fire','basic'].includes(s.key))damageMap.set(s.id,sixSkillId(id,s.key));
  this.core=new PvpCombat({actors:actors.map(a=>({id:a.id,name:a.id==='player'?'玩家':'對手',maxHealth:a.profile.quantities.health,maxResource:resourceMax(a.profile)})),
   skills:[...this.books.player,...this.books.enemy],
   eligibility:(a,s,t)=>this.eligible(a as DuelActor,s,t as DuelActor),
   damagePolicy:(a,t,s,n)=>{const mapped=damageMap.get(s);if(!mapped)throw new Error('Unmapped duel damage');return this.policy.resolve(a,t,mapped,n);}});
  if(config.enemyAI)this.ai.enemy=new DuelAI(config.enemyAI);
  if(config.playerAI)this.ai.player=new DuelAI(config.playerAI);
 }
 get time(){return this.core.time;}
 get ended(){return this.time>=DUEL.limit||this.core.snapshot(false).actors.some(a=>a.health<=0);}
 skills(id:DuelActor){return structuredClone(this.books[id]);}
 private other(id:DuelActor):DuelActor{return id==='player'?'enemy':'player';}
 private shiftDirection(id:DuelActor):Point {const pos=this.space.snapshot().positions;return this.profiles[id].job==='swordsman'?toward(pos[id] as Point,pos[this.other(id)] as Point):[...this.facing[id]];}
 private eligible(id:DuelActor,skillId:string,target:DuelActor):string|undefined {
  const skill=this.books[id]?.find(s=>s.id===skillId);if(!skill)return 'skill-owner';
  if(skill.target==='enemy'&&target!==this.other(id))return 'team';
  const d=this.space.snapshot().directions[id];
  if(skill.castMs>0&&d?.some(Boolean))return 'moving';
  if(skill.range){const blocked=this.space.eligibility(id,target,skill.range);if(blocked)return blocked;}
  if(skill.key==='shift'&&!this.space.previewShift(id,this.shiftDirection(id),DUEL.shift))return 'shift-blocked';
 }
 command(id:DuelActor,action:DuelAction):Outcome {
  if(!['player','enemy'].includes(id))return {ok:false,reason:'actor'};
  if(this.ended)return {ok:false,reason:'ended'};
  const actor=this.core.snapshot(false).actors.find(a=>a.id===id)!;
  if(action.type==='move'){
   if(actor.auras.some(a=>a.kind==='control')&&action.direction.some(Boolean))return {ok:false,reason:'controlled'};
   if(action.stopAt){
    const p=this.space.snapshot().positions[id],d=action.direction,q=action.stopAt;
    if(q.length!==2||!q.every(Number.isSafeInteger)||Math.abs(d[0])+Math.abs(d[1])!==1
      ||(d[0]!==0&&(q[1]!==p[1]||(q[0]-p[0])*d[0]<=0))||(d[1]!==0&&(q[0]!==p[0]||(q[1]-p[1])*d[1]<=0)))return {ok:false,reason:'move-stop'};
   }
   if(!this.space.setDirection(id,action.direction))return {ok:false,reason:'direction'};
   if(action.stopAt)this.moveStops[id]={point:[...action.stopAt],direction:[...action.direction]};else delete this.moveStops[id];
   if(action.direction.some(Boolean))this.facing[id]=[...action.direction];
   this.core.advanceTo(this.time);this.actions.push({at:this.time,type:'move',actorId:id,detail:action.direction.join(',')});return {ok:true};
  }
  if(action.type==='auto'){
   if(typeof action.enabled!=='boolean')return {ok:false,reason:'auto'};
   if(this.auto[id].enabled!==action.enabled)this.auto[id]={enabled:action.enabled,next:action.enabled?this.time+sixTraits(this.profiles[id].derived).attackMs:null};
   this.actions.push({at:this.time,type:'auto',actorId:id,detail:String(action.enabled)});return {ok:true};
  }
  if(action.type==='cancel')return this.core.execute({type:'cancel',actorId:id});
  if(action.type!=='cast')return {ok:false,reason:'command'};
  const skill=this.books[id].find(s=>s.key===action.key);if(!skill)return {ok:false,reason:'skill-owner'};
  const cursor=this.core.eventCount;
  const result=this.core.execute({type:'cast',actorId:id,skillId:skill.id,targetId:skill.target==='self'?id:this.other(id)});
  if(skill.key==='shift'&&this.core.eventsSince(cursor).some(e=>e.type==='cast-launched'&&e.skillId===skill.id)){
   const direction=this.shiftDirection(id),position=this.space.shift(id,direction,DUEL.shift);
   if(!position)throw new Error('Shift changed during atomic launch');
   delete this.moveStops[id];
   this.facing[id]=direction;this.actions.push({at:this.time,type:'shift',actorId:id,skillId:skill.id,detail:position.join(',')});
  }
  return result;
 }
 stopMovement(){for(const id of ['player','enemy'] as const)this.space.setDirection(id,[0,0]);this.moveStops={};}
 advanceTo(target:number){
  if(!Number.isSafeInteger(target)||target<this.time||target>DUEL.limit)throw new Error('Invalid duel time');
  while(this.time<target&&!this.ended){
   const state=this.core.snapshot(false);
   const next=Math.min(target,this.nextMove,this.nextAI,...state.actors.flatMap(a=>a.cast?[a.cast.endsAt]:[]),...Object.values(this.auto).flatMap(a=>a.next===null?[]:[a.next]));
   if(next===this.nextMove){
    this.space.step(id=>{const a=state.actors.find(a=>a.id===id)!;return a.health>0&&!a.auras.some(x=>x.kind==='control'&&x.expiresAt>next);});
    const positions=this.space.snapshot().positions;
    for(const id of ['player','enemy'] as const){const stop=this.moveStops[id];if(stop){const axis=stop.direction[0]?0:1;if((positions[id][axis]-stop.point[axis])*stop.direction[axis]>=0){this.space.setDirection(id,[0,0]);delete this.moveStops[id];}}}
    this.nextMove+=DUEL.stepMs;
   }
   this.core.advanceTo(next);
   for(const id of ['player','enemy'] as const){const auto=this.auto[id];if(auto.next!==null&&auto.next<=next){
    const result=this.command(id,{type:'cast',key:'basic'});auto.next=next+(result.ok?sixTraits(this.profiles[id].derived).attackMs:DUEL.stepMs);
   }}
   if(next===this.nextAI){
    for(const id of ['player','enemy'] as const){if(this.ended)break;const decision=this.ai[id]?.tick(this.observe(id));if(decision)this.traces[id]={...decision,result:this.command(id,decision.action)};}
    this.nextAI+=DUEL.aiMs;
   }
  }
  if(this.ended)this.stopMovement();
 }
 observe(id:DuelActor):Perception {
  const {actors}=this.core.snapshot(false),self=actors.find(a=>a.id===id)!,other=this.other(id),enemy=actors.find(a=>a.id===other)!;
  const s=this.space.snapshot(),cast=enemy.cast,castSkill=cast&&this.books[other].find(k=>k.id===cast.skillId);
  return frozen({now:this.time,self,maxHealth:this.profiles[id].quantities.health,maxResource:resourceMax(this.profiles[id]),job:this.profiles[id].job,
   position:s.positions[id] as Point,direction:s.directions[id] as Point,skills:this.skills(id),auto:this.auto[id].enabled,
   enemy:this.space.eligibility(id,other,DUEL.vision)?null:{position:s.positions[other] as Point,healthRatio:enemy.health/this.profiles[other].quantities.health,auras:enemy.auras,
    cast:cast&&castSkill?{key:castSkill.key,startedAt:cast.startedAt,endsAt:cast.endsAt,interruptible:castSkill.interruptible&&castSkill.prevention==='silence'}:null}});
 }
 eventsSince(cursor:number){return this.core.eventsSince(cursor);}
 get eventCount(){return this.core.eventCount;}
 snapshot(includeEvents=true){return {mode:DUEL.mode,core:this.core.snapshot(includeEvents),...this.space.snapshot(),profiles:this.profiles,
  auto:structuredClone(this.auto),rng:this.policy.snapshot(),ai:Object.fromEntries(Object.entries(this.ai).map(([id,ai])=>[id,ai.snapshot()])),
  traces:structuredClone(this.traces),actions:includeEvents?structuredClone(this.actions):[]};}
}
