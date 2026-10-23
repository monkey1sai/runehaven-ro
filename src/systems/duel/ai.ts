import { DUEL, type AIStyle, type DuelKey } from '../../config/duel';
import type { ActorSnapshot, AuraSnapshot } from '../pvp';
import type { Point } from '../archStudy/space';
import type { DuelSkill } from './kit';
export type DuelAction={type:'cast';key:DuelKey}|{type:'move';direction:Point;stopAt?:Point}|{type:'cancel'}|{type:'auto';enabled:boolean};
export interface Perception {
 now:number;self:ActorSnapshot;maxHealth:number;maxResource:number;job:'swordsman'|'magician';position:Point;direction:Point;
 skills:DuelSkill[];auto:boolean;
 enemy:null|{position:Point;healthRatio:number;auras:AuraSnapshot[];cast:null|{key:DuelKey;startedAt:number;endsAt:number;interruptible:boolean}};
}
export interface Decision {action:DuelAction;reason:string;perceivedAt:number;due:number}
export function frozen<T>(v:T):T {if(v&&typeof v==='object'){Object.values(v).forEach(frozen);Object.freeze(v);}return v;}
export function toward(a:Point,b:Point):Point {const dx=b[0]-a[0],dy=b[1]-a[1];return Math.abs(dx)>=Math.abs(dy)?[Math.sign(dx),0]:[0,Math.sign(dy)];}
/** Receives only a detached, frozen perception. No world, command queue or RNG access. */
export class DuelAI {
 private pending:Decision|null=null;
 private lastSeen:{at:number;position:Point}|null=null;
 private castSeen=-1;private damageCasts=0;private fake=false;private nextSchool:DuelKey='frost';
 private baitUntil=0;private nextBaitAt=0;
 private coverDestination:Point|null=null;
 constructor(readonly style:AIStyle) {if(!Object.hasOwn(DUEL.reaction,style))throw new Error('Invalid AI style');}
 snapshot(){return structuredClone({style:this.style,pending:this.pending,lastSeen:this.lastSeen});}
 tick(o:Perception):Decision|null {
  if(o.enemy)this.lastSeen={at:o.now,position:[...o.enemy.position]};
  else if(this.lastSeen&&o.now-this.lastSeen.at>DUEL.memoryMs)this.lastSeen=null;
  if(this.pending){if(o.now<this.pending.due)return null;const done=this.pending;this.pending=null;return done;}
  const choice=this.choose(o);if(choice)this.pending=frozen({...choice,perceivedAt:o.now,due:o.now+DUEL.reaction[this.style]});
  return null;
 }
 private choose(o:Perception):{action:DuelAction;reason:string}|null {
  const a=o.self,e=o.enemy,controlled=a.auras.some(x=>x.kind==='control');
  const can=(key:DuelKey)=>{const s=o.skills.find(x=>x.key===key);return !!s&&a.resource>=s.cost&&(a.cooldowns[s.id]??0)<=o.now
   &&(!controlled||s.usableWhileControlled)&&(!a.cast||s.usableWhileCasting)&&(!s.gcdMs||a.gcdUntil<=o.now)
   &&(s.prevention==='none'||!s.school.some(k=>(a.schoolLocks[k]??0)>o.now));};
  const cast=(key:DuelKey,reason:string)=>({action:{type:'cast' as const,key},reason});
  const move=(direction:Point,reason:string,stopAt?:Point)=>({action:{type:'move' as const,direction,...(stopAt?{stopAt}:{})},reason});
  if(controlled)return can('release')?cast('release','脫離可見硬控'):null;
  if(this.style==='deceptive'&&a.cast){
   const key=o.skills.find(x=>x.id===a.cast!.skillId)?.key;
   if((key==='frost'||key==='fire')&&a.cast.startedAt!==this.castSeen){this.castSeen=a.cast.startedAt;this.fake=(++this.damageCasts%2)===1;this.nextSchool=key==='frost'?'fire':'frost';}
   if(this.fake&&o.now-a.cast.startedAt>=600)return {action:{type:'cancel'},reason:'固定節奏假唱；下一次換學派'};
  }
  if(e?.cast?.interruptible&&can('interrupt')&&this.distance(o)<=o.skills.find(s=>s.key==='interrupt')!.range)return cast('interrupt','觀察讀條後延遲打斷');
  const hp=a.health/o.maxHealth,enemyBurst=e?.auras.some(x=>x.kind==='attack');
  if(can('guard')&&(hp<(this.style==='defensive'?.85:.45)||enemyBurst))return cast('guard','防禦交換');
  if(a.cast)return null;
  if(a.resource<(this.style==='defensive'?.55:.25)*o.maxResource&&can('recover')){
   if(o.direction.some(Boolean))return move([0,0],'停步尋找恢復窗口');
   return cast('recover','恢復有限資源');
  }
  if(!o.auto)return {action:{type:'auto',enabled:true},reason:'啟用合法普攻'};
  if(this.style==='defensive'&&hp<.3){
   // Own position and static geometry only: go around the pillar, never through it.
   this.coverDestination??=[o.position[0]<=27000?24000:30000,24000];
   const [flank,bottom]=this.coverDestination;
   const waypoint:Point=Math.abs(o.position[0]-flank)>150?[flank,o.position[1]]:[o.position[0],bottom];
   const direction=toward(o.position,waypoint);
   if(Math.hypot(o.position[0]-waypoint[0],o.position[1]-waypoint[1])>150)return move(direction,'低血撤向柱側掩體',waypoint);
   if(o.direction.some(Boolean))return move([0,0],'在掩體側停步');
   if(!e)return null;
  }
  if(!e){
   const remembered=this.lastSeen&&o.now-this.lastSeen.at<=DUEL.memoryMs?this.lastSeen.position:null;
   const waypoint:Point=remembered??(Math.floor(o.now/5000)%2?[32000,14000]:[22000,14000]);
   // Known static pillar route; never uses an unseen actor's current position.
   const route:Point=o.position[1]>14000?[o.position[0],14000]:waypoint;
   return move(toward(o.position,route),remembered?'追蹤短期最後可見位置':'失去視野，沿固定路點巡行');
  }
  const distance=this.distance(o);
  if(this.style==='deceptive'&&o.job==='swordsman'){
   if(o.now>=this.nextBaitAt&&distance<=3300){
    this.baitUntil=o.now+DUEL.reaction.deceptive+1200;this.nextBaitAt=o.now+8000;
    return move(toward(e.position,o.position),'固定節奏佯退誘招');
   }
   if(o.now<this.baitUntil)return null; // Keep the committed retreat, without reading enemy intent.
   if(this.baitUntil){this.baitUntil=0;if(distance<=12000&&can('shift'))return cast('shift','佯退後突進反打');}
  }
  if(this.style==='defensive'&&o.job==='magician'&&distance<8000){
   const away=toward(e.position,o.position);
   if(o.direction[0]!==away[0]||o.direction[1]!==away[1])return move(away,'保守拉距離');
   if(o.job==='magician'&&distance<4000&&can('shift'))return cast('shift','沿撤退方向閃移');
  } else if(distance>(o.job==='swordsman'?2700:25000)){
   if(o.job==='swordsman'&&distance<=12000&&can('shift'))return cast('shift','接近攻擊距離');
   return move(toward(o.position,e.position),'接近可見對手');
  }
  // Casting requires a stable stance, including after a deliberate kite step.
  if(o.direction.some(Boolean))return move([0,0],'停步攻防');
  if(can('control')&&!e.auras.some(x=>x.kind==='control')&&distance<=o.skills.find(s=>s.key==='control')!.range)return cast('control','創造控制窗口');
  if(can('burst')&&!(this.style==='defensive'&&e.auras.some(x=>x.kind==='defense')))return cast('burst','建立爆發窗口');
  const keys:DuelKey[]=o.job==='swordsman'?['break']:this.nextSchool==='fire'?['fire','frost']:['frost','fire'];
  for(const key of keys)if(can(key)&&distance<=o.skills.find(s=>s.key===key)!.range)return cast(key,'合法傷害技能');
  return null;
 }
 private distance(o:Perception){return o.enemy?Math.hypot(o.enemy.position[0]-o.position[0],o.enemy.position[1]-o.position[1]):Infinity;}
}
