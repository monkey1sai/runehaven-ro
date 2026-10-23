import { DUEL, DUEL_KITS, type DuelKey } from '../../config/duel';
import { sixCastMs, sixSkillsFor, sixTraits } from '../archStudy/sixStatPolicy';
import type { StudyProfile } from '../archStudy/profile';
import type { Effect, SkillDefinition } from '../pvp';
export type DuelSkill=SkillDefinition & {key:DuelKey;hotkey:string;range:number};
export const duelId=(actor:string,key:DuelKey)=>`${DUEL.prefix}${actor}/${key}`;
export const resourceMax=(p:StudyProfile)=>p.job==='swordsman'?1000:Math.floor(p.quantities.mana/16);
export function duelKit(actor:string,p:StudyProfile):DuelSkill[]{
 const verified=sixSkillsFor(actor,p); // Verifies issued, immutable profile and actor ID.
 const effects=(key:DuelKey):Effect[]=>{
  if(key==='break')return [{type:'damage',amount:p.quantities.physical}];
  if(key==='frost'||key==='fire')return [{type:'damage',amount:p.quantities.magical*(key==='fire'?.8:1)}];
  if(key==='interrupt')return [{type:'interrupt',lockMs:4000}];
  if(key==='guard'||key==='burst')return [{type:'modifier',kind:key==='guard'?'defense':'attack',multiplier:key==='guard'?.5:1.5,durationMs:key==='guard'?3000:5000}];
  if(key==='control')return [{type:'control',group:'stun',durationMs:p.job==='swordsman'?3000:2000,exclusiveKey:'duel-stun'}];
  if(key==='release')return [{type:'cleanse'}];
  if(key==='recover')return [{type:'resource',amount:DUEL.resourceGain}];
  return [];
 };
 const result:DuelSkill[]=DUEL_KITS[p.job].map(k=>({
  id:duelId(actor,k.key),key:k.key,name:k.label,hotkey:k.hotkey,range:k.range,target:k.range>0?'enemy':'self',
  school:[k.school],castMs:sixCastMs(k.cast,sixTraits(p.derived).castHasteBp),gcdMs:k.gcd??0,cooldownMs:k.cd,cost:k.cost,
  prevention:k.key==='release'?'none':p.job==='magician'||k.key==='recover'?'silence':'none',interruptible:k.cast>0,
  usableWhileCasting:['guard','burst','interrupt','release'].includes(k.key),usableWhileControlled:k.key==='release',effects:effects(k.key),
 }));
 const basic=verified.find(s=>s.name==='basic')!;
 result.push({...basic,id:duelId(actor,'basic'),key:'basic',name:'普攻',hotkey:'t',range:3000});return result;
}
