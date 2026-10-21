import { describe,it,expect } from 'vitest';
import { freezeProfile } from '../../src/systems/archStudy/profile';
import { StudyWorld } from '../../src/systems/archStudy/world';
const sword=()=>freezeProfile({job:'swordsman',stats:{str:20,agi:1,vit:20,int:1,dex:10,luk:1}});
const mage=()=>freezeProfile({job:'magician',stats:{str:1,agi:1,vit:10,int:20,dex:20,luk:1}});
const create=(cover=false,advice?:()=>Promise<unknown>)=>new StudyWorld({actors:[
 {id:'mage',profile:mage(),team:1,position:cover?[24000,14000]:[20000,19000]},
 {id:'sword',profile:sword(),team:2,position:cover?[30000,14000]:[22000,19000]},
],companion:advice?{actorId:'sword',requestAdvice:advice}:undefined});
const act=(w:any,actorId:string,skill:string,targetId?:string)=>w.submit({seq:w.snapshot().sequence+1,atMs:w.snapshot().core.now,type:'cast',actorId,skillId:actorId+'/'+skill,targetId});
const actor=(w:any,id:string)=>w.snapshot().core.actors.find((a:any)=>a.id===id);
const move=(w:any,id:string,direction:number[])=>w.submit({seq:w.snapshot().sequence+1,atMs:w.snapshot().core.now,type:'move',actorId:id,direction});
describe('A0-02/03 true-core counterplay and spatial eligibility',()=>{
 it.each(['interrupt','guard'])('records the visible threat and earliest legal %s response at t0 with zero prefix damage',skill=>{
  const w=create();expect(act(w,'mage','frost','sword').ok).toBe(true);
  expect(w.perceive('sword')[0].cast).toEqual({endsAt:2000,interruptible:true});
  const threat=w.snapshot().events[0];
  expect(threat).toMatchObject({atMs:0,ordinal:0,kind:'cast-started',actor:'mage',target:'sword',payload:{skillId:'mage/frost'}});
  expect(threat.ruleRefs).toContain('src/systems/pvp/index.ts::PvpCombat.execute');
  expect(w.snapshot().events.filter(e=>e.kind==='damage')).toEqual([]);
  expect(()=>w.advanceTo(-1)).toThrow(/time/);
  expect(act(w,'sword',skill,skill==='interrupt'?'mage':undefined).ok).toBe(true);
  expect(w.snapshot().events[1]).toMatchObject({atMs:0,ordinal:1,kind:'cast-started',actor:'sword'});
  w.advanceTo(2000);
  expect(actor(w,'sword').health).toBe(skill==='interrupt'?2508:2401);
  expect(actor(w,'sword').resource).toBe(skill==='interrupt'?900:1000);
  expect(actor(w,'sword').cooldowns['sword/'+skill]).toBe(skill==='interrupt'?10000:30000);
  expect(actor(w,'mage').schoolLocks).toEqual(skill==='interrupt'?{frost:4000}:{});
 });
 it('RO-derived frost lands for214; guard at1999 halves at impact; interrupt prevents it with cost/CD/lock',()=>{
  const open:any=create();expect(act(open,'mage','frost','sword').ok).toBe(true);open.advanceTo(2000);
  expect(actor(open,'sword').health).toBe(2294);expect(actor(open,'mage').resource).toBe(15908);
  const guard:any=create();act(guard,'mage','frost','sword');guard.advanceTo(1999);act(guard,'sword','guard');guard.advanceTo(2000);
  expect(actor(guard,'sword').health).toBe(2401);expect(actor(guard,'sword').cooldowns['sword/guard']).toBe(31999);
  const kick:any=create();act(kick,'mage','frost','sword');kick.advanceTo(100);act(kick,'sword','interrupt','mage');kick.advanceTo(2000);
  expect(actor(kick,'sword')).toMatchObject({health:2508,resource:900,cooldowns:{'sword/interrupt':10100}});
  expect(actor(kick,'mage')).toMatchObject({resource:16108,cast:null,gcdUntil:100,schoolLocks:{frost:4100}});
  expect(act(kick,'mage','fire','sword').ok).toBe(true);kick.advanceTo(3500);expect(actor(kick,'sword').health).toBe(2337);
 });
 it('fake-cast clears only owned GCD; empty interrupt costs but does not lock',()=>{
  const w:any=create();act(w,'mage','frost','sword');w.advanceTo(50);
  w.submit({seq:2,atMs:50,type:'cancel',actorId:'mage'});act(w,'sword','interrupt','mage');
  expect(actor(w,'mage')).toMatchObject({gcdUntil:50,schoolLocks:{},resource:16108});
  expect(actor(w,'sword')).toMatchObject({resource:900,cooldowns:{'sword/interrupt':10050}});
 });
 it('cannot borrow another actor book; rejected commands do not mutate core',()=>{
  const w:any=create(),before=w.snapshot();
  expect(w.submit({seq:1,atMs:0,type:'cast',actorId:'sword',skillId:'mage/frost',targetId:'mage'}).ok).toBe(false);
  expect(w.snapshot()).toEqual(before);
  expect(w.submit({seq:1,atMs:1,type:'cast',actorId:'mage',skillId:'mage/frost',targetId:'sword'}).ok).toBe(false);
 });
 it('target walks around pillar: valid at start, LOS fails at launch without spending mana or damage',()=>{
  const w:any=create(true);act(w,'mage','frost','sword');move(w,'sword',[0,1]);w.advanceTo(600);move(w,'sword',[0,0]);
  expect(w.snapshot().positions.sword).toEqual([30000,17000]);w.advanceTo(2000);
  expect(actor(w,'sword').health).toBe(2508);expect(actor(w,'mage').resource).toBe(16108);
  expect(w.snapshot().core.events.at(-1)).toMatchObject({type:'cast-failed',detail:'line-of-sight'});
  const before=w.snapshot();expect(act(w,'mage','frost','sword').reason).toBe('line-of-sight');expect(w.snapshot()).toEqual(before);
 });
 it('swept radius collision blocks pillar penetration; moving caster cancels instead of launching',()=>{
  const w:any=create();move(w,'sword',[1,0]);w.advanceTo(1000);
  expect(w.snapshot().positions.sword[0]).toBe(24600);
  const c:any=create();act(c,'mage','frost','sword');move(c,'mage',[-1,0]);c.advanceTo(2000);
  expect(actor(c,'mage').cast).toBeNull();expect(actor(c,'sword').health).toBe(2508);
 });
 it('movement cancellation is stamped at20ms regardless of frame partition',()=>{
  const run=(split:boolean)=>{const w:any=create();act(w,'mage','frost','sword');move(w,'mage',[-1,0]);if(split)w.advanceTo(19);w.advanceTo(20);return w.snapshot();};
  const a=run(false),b=run(true);expect(a).toEqual(b);expect(a.core.events.at(-1)).toMatchObject({at:20,type:'cast-cancelled'});
 });
 it('melee start rejects range, and projectile launch rejects target beyond30m',()=>{
  const w:any=create(true);expect(act(w,'sword','interrupt','mage').reason).toBe('range');
  const c:any=new StudyWorld({actors:[{id:'mage',profile:mage(),team:1,position:[1000,1000]},{id:'sword',profile:sword(),team:2,position:[30000,1000]}]});
  act(c,'mage','frost','sword');move(c,'sword',[1,0]);c.advanceTo(2000);
  expect(actor(c,'sword').health).toBe(2508);expect(c.snapshot().core.events.at(-1)?.detail).toBe('range');
 });
});
describe('A0-04/05 actual shared-world replay and companion fallback',()=>{
 it.each(['offline','timeout','invalid'] as const)('InterruptPriority survives %s advice, uses visible cast, costs100 and locks4000',async kind=>{
  const advice=kind==='offline'?()=>Promise.reject(Error('offline')):kind==='timeout'?()=>new Promise<unknown>(()=>{}):()=>Promise.resolve({damage:999999});
  const w:any=create(false,advice);w.orderInterruptPriority('mage');act(w,'mage','frost','sword');await Promise.resolve();await Promise.resolve();
  w.advanceTo(100);expect(actor(w,'mage')).toMatchObject({cast:null,schoolLocks:{frost:4100}});
  expect(actor(w,'sword').resource).toBe(900);expect(w.snapshot().companion.order).toBe('mage');
  w.advanceTo(6000);expect(actor(w,'sword').health).toBe(2508);
 });
 it('a distinct owned companion protects the player without replacing the player actor',()=>{
  const w=new StudyWorld({actors:[{id:'mage',profile:mage(),team:1,position:[20000,19000]},{id:'player',profile:sword(),team:2,position:[20000,22000]},{id:'companion',profile:sword(),team:2,position:[22000,19000]}],companion:{actorId:'companion',requestAdvice:()=>Promise.reject(Error('offline'))}});
  w.orderInterruptPriority('mage');act(w,'mage','frost','player');w.advanceTo(100);
  expect(actor(w,'mage').schoolLocks.frost).toBe(4100);expect(actor(w,'companion').resource).toBe(900);expect(actor(w,'player').resource).toBe(1000);
 });
 it('hidden cast cannot trigger BT and resource-starved companion cannot cheat',()=>{
  const hidden:any=create(true,()=>new Promise(()=>{}));hidden.orderInterruptPriority('mage');move(hidden,'sword',[0,1]);hidden.advanceTo(600);move(hidden,'sword',[0,0]);
  // Mage can self guard, but the occluded hostile actor is not projected at all.
  expect(hidden.perceive('sword').some((x:any)=>x.id==='mage')).toBe(false);
  const w:any=create(false,()=>new Promise(()=>{}));
  for(let i=0;i<10;i++){w.advanceTo(i*10000);act(w,'sword','interrupt','mage');}
  w.advanceTo(100000);w.orderInterruptPriority('mage');act(w,'mage','frost','sword');w.advanceTo(100100);
  expect(actor(w,'sword').resource).toBe(0);expect(actor(w,'mage').cast).not.toBeNull();
 });
 it('same commands/time/seed give identical complete snapshots at30/60/144Hz and direct advance',()=>{
  const run=(hz:number|null)=>{const w:any=create(false,()=>new Promise(()=>{}));w.orderInterruptPriority('mage');act(w,'mage','frost','sword');act(w,'sword','guard');
   if(hz===null)w.advanceTo(10000);else{w.frame(0);for(let i=1;i<=hz*10;i++)w.frame(i*1000/hz);}
   return w.snapshot();};
  const expected=run(null);expect(expected.rng).toEqual({seed:1,combatCounter:0});
  expect(expected.events).toHaveLength(expected.core.events.length);
  expected.events.forEach((event:any,index:number)=>{
   const raw=expected.core.events[index];
   expect(event).toMatchObject({atMs:raw.at,ordinal:index,kind:raw.type,actor:raw.actorId,target:raw.targetId??null,payload:{skillId:raw.skillId??null,detail:raw.detail??null}});
   expect(event.ruleRefs.length).toBeGreaterThan(0);
  });
  for(const hz of [30,60,144])expect(run(hz)).toEqual(expected);
 });
});
