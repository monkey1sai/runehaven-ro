import { DUEL, type AIStyle, type DuelKey } from '../../config/duel';
import { SIX_PRESETS } from '../../config/sixStatPvp';
import { freezeProfile, type StudyProfile } from '../../systems/archStudy/profile';
import { DuelWorld, type Outcome } from '../../systems/duel/world';
import type { DuelAction } from '../../systems/duel/ai';
import { PvpFrameClock } from '../pvp-clock';
export type DuelOptions={job:StudyProfile['job'];enemyJob:StudyProfile['job'];preset:keyof typeof SIX_PRESETS;style:AIStyle};
export class DuelSession {
 private world!:DuelWorld;private clock=new PvpFrameClock();private remainder=0;
 private phase:'ready'|'running'|'paused'|'ended'='ready';private options!:DuelOptions;
 constructor(options:DuelOptions={job:'swordsman',enemyJob:'magician',preset:'str',style:'aggressive'}){this.restart(options);}
 get skills(){return this.world.skills('player');}
 restart(options=this.options):Outcome {
  if(this.phase==='running'||this.phase==='paused')return {ok:false,reason:'finish-or-abandon'};
  const player=freezeProfile({job:options.job,stats:SIX_PRESETS[options.preset]});
  const enemy=freezeProfile({job:options.enemyJob,stats:SIX_PRESETS[options.enemyJob==='swordsman'?'str':'int']});
  this.world=new DuelWorld({player,enemy,enemyAI:options.style});this.options={...options};this.clock.reset();this.remainder=0;this.phase='ready';return {ok:true};
 }
 start(){if(this.phase==='ready'||this.phase==='paused'){this.phase='running';this.clock.pause();}}
 pause(){if(this.phase==='running'){this.phase='paused';this.clock.pause();this.world.stopMovement();}}
 abandon(){this.phase='ended';this.world.stopMovement();this.clock.pause();}
 frame(timestamp:number){
  if(this.phase!=='running')return;
  this.remainder+=this.clock.tick(timestamp);const elapsed=Math.floor(this.remainder/DUEL.stepMs)*DUEL.stepMs;this.remainder-=elapsed;
  if(elapsed)this.world.advanceTo(Math.min(DUEL.limit,this.world.time+elapsed));
  if(this.world.ended){this.phase='ended';this.clock.pause();}
 }
 command(action:DuelAction):Outcome {
  if(this.phase!=='running')return {ok:false,reason:'not-running'};
  const result=this.world.command('player',action);if(this.world.ended){this.phase='ended';this.world.stopMovement();}return result;
 }
 cast(key:DuelKey){return this.command({type:'cast',key});}
 eventsSince(cursor:number){return this.world.eventsSince(cursor);}
 get eventCount(){return this.world.eventCount;}
 snapshot(includeEvents=true){const world=this.world.snapshot(includeEvents);return {phase:this.phase,options:{...this.options},world,
  result:world.core.actors[0].health<=0?'defeat':world.core.actors[1].health<=0?'victory':world.core.now>=DUEL.limit?'timeout':null};}
}
