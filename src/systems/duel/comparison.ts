import { AI_STYLES, DUEL, type AIStyle } from '../../config/duel';
import { SIX_PRESETS, SIX_STAT_KEYS } from '../../config/sixStatPvp';
import { freezeProfile, type StudyProfile } from '../archStudy/profile';
import { DuelWorld } from './world';
export function compareBout(job:StudyProfile['job'],enemyJob:StudyProfile['job'],preset:keyof typeof SIX_PRESETS,style:AIStyle){
 const player=freezeProfile({job,stats:SIX_PRESETS[preset]}),enemy=freezeProfile({job:enemyJob,stats:SIX_PRESETS[enemyJob==='swordsman'?'str':'int']});
 const w=new DuelWorld({player,enemy,enemyAI:style,playerAI:'aggressive'});w.advanceTo(DUEL.comparisonMs);
 const snapshot=w.snapshot(),events=snapshot.core.events,[p,e]=snapshot.core.actors;
 const sum=(id:string)=>events.filter(e=>e.type==='damage'&&e.actorId===id).reduce((n,e)=>n+Number(e.detail),0);
 return {job,enemyJob,preset,style,spent:player.ledger.spent,budget:player.ledger.budget,seed:1,duration:snapshot.core.now,
  damage:sum('player'),taken:sum('enemy'),health:p.health,resource:p.resource,crits:events.filter(e=>e.type==='critical'&&e.actorId==='player').length,
  emptyInterrupts:events.filter(e=>e.type==='interrupt-missed'&&e.actorId==='player').length,
  result:p.health<=0?'defeat':e.health<=0?'victory':'time-limit',snapshot};
}
export type ComparisonRow=ReturnType<typeof compareBout>;
export function compareMatrix(job:StudyProfile['job'],enemyJob:StudyProfile['job']){
 return SIX_STAT_KEYS.flatMap(preset=>AI_STYLES.map(style=>compareBout(job,enemyJob,preset,style)));
}
