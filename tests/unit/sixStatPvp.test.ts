import { describe,it,expect } from 'vitest';
import { SIX_PRESETS,SIX_STAT_KEYS } from '../../src/config/sixStatPvp';
import { freezeProfile } from '../../src/systems/archStudy/profile';
import { StudyWorld } from '../../src/systems/archStudy/world';
import { sixTraits,sixCastMs,sixSkillsFor,sixSkillId, SixStatPolicy } from '../../src/systems/archStudy/sixStatPolicy';
import { PvpCombat,type SkillDefinition } from '../../src/systems/pvp';
import { GreyboxSession } from '../../src/ui/combat-greybox/session';
import type { RoBaseStats } from '../../src/data/stats/types';

const low={str:1,agi:1,vit:1,int:1,dex:1,luk:1};
const profile=(stats=low,job:'swordsman'|'magician'='swordsman')=>freezeProfile({job,stats});
function world(a=low,b=low,job:'swordsman'|'magician'='swordsman',position:[number,number]=[26000,14000]){
 return new StudyWorld({sixStats:true,actors:[{id:'a',team:1,position:[24000,14000],profile:profile(a,job)},{id:'b',team:2,position,profile:profile(b,'magician')}]});
}
type Input=Parameters<StudyWorld['submit']>[0];
function send(w:StudyWorld,c:Omit<Input,'seq'|'atMs'>|Record<string,unknown>){return w.submit({...c,seq:w.sequence+1,atMs:w.time} as Input);}
const cast=(w:StudyWorld,id:string,key:string,target=id==='a'?'b':'a')=>send(w,{type:'cast',actorId:id,skillId:sixSkillId(id,key),targetId:target});
const auto=(w:StudyWorld,id='a')=>send(w,{type:'auto',actorId:id,targetId:id==='a'?'b':'a',enabled:true});
const damage=(w:StudyWorld,id='a')=>w.snapshot().core.events.filter(e=>e.type==='damage'&&e.actorId===id);
const launches=(w:StudyWorld,id='a')=>w.snapshot().core.events.filter(e=>e.type==='cast-launched'&&e.actorId===id&&e.skillId===sixSkillId(id,'basic'));

describe('six-stat actual PvP policy',()=>{
 it('issues six equally priced legal builds; invalid builds cannot reach a world',()=>{
  for(const key of SIX_STAT_KEYS)expect(profile(SIX_PRESETS[key]).ledger).toEqual({spent:135,budget:139,remaining:4});
  for(const stats of [{...low,agi:99},{...low,dex:150},{...low,luk:NaN},{...low,int:2.5},{...low,unknown:1}])expect(()=>profile(stats as RoBaseStats)).toThrow();
 });
 it('STR and INT increase actual physical and magical impact without double scaling',()=>{
  const a=world(),b=world(SIX_PRESETS.str);cast(a,'a','break');cast(b,'a','break');
  expect(Number(damage(b)[0].detail)).toBeGreaterThan(Number(damage(a)[0].detail));
  const c=world(low,low,'magician'),d=world(SIX_PRESETS.int,low,'magician');cast(c,'a','frost');cast(d,'a','frost');c.advanceTo(2000);d.advanceTo(2000);
  expect(Number(damage(d)[0].detail)).toBeGreaterThan(Number(damage(c)[0].detail));
  expect(d.combatState().actors[0].resource).toBe(profile(SIX_PRESETS.int,'magician').quantities.mana-200);
 });
 it('VIT changes actual HP and physical reduction; INT changes incoming magic reduction',()=>{
  const hit=(target:RoBaseStats,magic=false)=>{
   const w=world(low,target,magic?'magician':'swordsman');cast(w,'a',magic?'frost':'break');w.advanceTo(2000);return w;
  };
  expect(Number(damage(hit(SIX_PRESETS.vit))[0].detail)).toBeLessThan(Number(damage(hit(low))[0].detail));
  expect(hit(SIX_PRESETS.vit).combatState().actors[1].health).toBeGreaterThan(hit(low).combatState().actors[1].health);
  expect(Number(damage(hit(SIX_PRESETS.int,true))[0].detail)).toBeLessThan(Number(damage(hit(low,true))[0].detail));
 });
 it('AGI changes actual swing timestamps and defender FLEE changes hit results with the same seed',()=>{
  const slow=world(),fast=world(SIX_PRESETS.agi);auto(slow);auto(fast);slow.advanceTo(10000);fast.advanceTo(10000);
  expect(launches(fast)[0].at).toBe(1458);expect(launches(slow)[0].at).toBe(1498);
  expect(launches(fast)[1].at-launches(fast)[0].at).toBe(1458);
  const base=world(),dodge=world(low,SIX_PRESETS.agi);auto(base);auto(dodge);base.advanceTo(24000);dodge.advanceTo(24000);
  // Seed1 ninth hit roll=8608; earlier outcomes identical. Compare this boundary,
  // not aggregate counts after a miss intentionally skips a crit draw.
  expect(damage(base).some(e=>e.at===13482)).toBe(true);
  expect(dodge.snapshot().core.events.some(e=>e.at===13482&&e.type==='attack-missed')).toBe(true);
 });
 it('DEX changes actual cast completion and improves basic hits against high FLEE',()=>{
  const slow=world(low,low,'magician'),fast=world(SIX_PRESETS.dex,low,'magician');cast(slow,'a','frost');cast(fast,'a','frost');
  const end=fast.combatState().actors[0].cast!.endsAt;expect(end).toBeLessThan(slow.combatState().actors[0].cast!.endsAt);
  fast.advanceTo(end-1);expect(damage(fast)).toHaveLength(0);fast.advanceTo(end);expect(damage(fast)).toHaveLength(1);
  expect(fast.combatState().actors[0].gcdUntil).toBe(1500);
  const base=world(low,SIX_PRESETS.agi),hit=world(SIX_PRESETS.dex,SIX_PRESETS.agi);auto(base);auto(hit);base.advanceTo(24000);hit.advanceTo(24000);
  expect(base.snapshot().core.events.some(e=>e.at===13482&&e.type==='attack-missed')).toBe(true);
  expect(damage(hit).some(e=>e.at===13482)).toBe(true);
 });
 it('LUK produces real capped crits; miss never produces damage or critical',()=>{
  const lowLuck=world(),luck=world(SIX_PRESETS.luk);auto(lowLuck);auto(luck);lowLuck.advanceTo(20000);luck.advanceTo(20000);
  expect(lowLuck.snapshot().core.events.some(e=>e.type==='critical')).toBe(false);
  const critical=luck.snapshot().core.events.find(e=>e.type==='critical')!;expect(critical).toBeDefined();
  expect(Number(damage(luck).find(e=>e.at===critical.at)!.detail)).toBeGreaterThan(Number(damage(luck)[0].detail));
  const evasive=world(low,SIX_PRESETS.agi);auto(evasive);evasive.advanceTo(24000);
  for(const miss of evasive.snapshot().core.events.filter(e=>e.type==='attack-missed'))expect(evasive.snapshot().core.events.some(e=>e.at===miss.at&&['damage','critical'].includes(e.type))).toBe(false);
 });
 it('guard multiplies mitigation once at impact, with one final rounding',()=>{
  const w=world(SIX_PRESETS.int,SIX_PRESETS.vit,'magician');cast(w,'a','frost');cast(w,'b','guard','b');w.advanceTo(2000);
  // INT40 mage: MATK65..104 => unit229. Defender mage totalINT1/VIT40 => MDEF21 =>190bp.
  expect(Number(damage(w)[0].detail)).toBe(Math.round(229*.981*.5));
 });
 it('range, LOS, casting and rejected commands consume no RNG; no catchup burst',()=>{
  const far=world(low,low,'magician',[50000,14000]);auto(far);far.advanceTo(5000);expect(far.snapshot().rng.combatCounter).toBe(0);
  const blocked=new StudyWorld({sixStats:true,actors:[{id:'a',team:1,position:[24500,16000],profile:profile(low,'magician')},{id:'b',team:2,position:[26000,14500],profile:profile()}]});
  expect(cast(blocked,'a','basic')).toEqual({ok:false,reason:'line-of-sight'});
  auto(blocked);blocked.advanceTo(5000);expect(blocked.snapshot().rng.combatCounter).toBe(0);
  const w=world(low,low,'magician');auto(w);cast(w,'a','frost');w.advanceTo(1900);expect(w.snapshot().rng.combatCounter).toBe(0);
  expect(cast(w,'a','fire').ok).toBe(false);expect(w.snapshot().rng.combatCounter).toBe(0);
  w.advanceTo(2100);expect(launches(w)).toHaveLength(1);w.advanceTo(2200);expect(launches(w)).toHaveLength(1);
 });
 it('movement cancels a cast, only a legal launch spends mana, and instant skills stay instant',()=>{
  const w=world(SIX_PRESETS.dex,low,'magician');cast(w,'a','frost');send(w,{type:'move',actorId:'a',direction:[-1,0]});w.advanceTo(20);
  expect(w.combatState().actors[0].cast).toBeNull();expect(w.combatState().actors[0].resource).toBe(profile(SIX_PRESETS.dex,'magician').quantities.mana);
  expect(w.snapshot().rng.combatCounter).toBe(0);expect(cast(w,'a','guard','a').ok).toBe(true);expect(w.combatState().actors[0].cast).toBeNull();
 });
 it('basic remains physical for mage and cannot evade casting or control gates',()=>{
  const p=profile(low,'magician'),basic=sixSkillsFor('a',p).find(s=>s.name==='basic')!;
  expect(basic).toMatchObject({prevention:'none',school:['physical'],gcdMs:0,castMs:0,cost:0});
  const stun:SkillDefinition={id:'stun',name:'fixture',target:'enemy',school:['physical'],castMs:0,gcdMs:0,cooldownMs:0,cost:0,prevention:'none',interruptible:false,effects:[{type:'control',group:'stun',durationMs:3000}]};
  const policy=new SixStatPolicy([{id:'a',profile:p},{id:'b',profile:p}]);
  const c=new PvpCombat({actors:['a','b'].map(id=>({id,name:id,maxHealth:10000,maxResource:10000})),skills:[basic,stun],damagePolicy:(...args)=>policy.resolve(...args)});
  c.execute({type:'cast',actorId:'b',skillId:'stun',targetId:'a'});
  expect(c.execute({type:'cast',actorId:'a',skillId:basic.id,targetId:'b'})).toEqual({ok:false,reason:'controlled'});expect(policy.snapshot().combatCounter).toBe(0);
  c.advanceTo(3000);expect(c.execute({type:'cast',actorId:'a',skillId:basic.id,targetId:'b'}).ok).toBe(true);
 });
 it('kills stop subsequent auto damage and remove the persistent attack order',()=>{
  const w=world(SIX_PRESETS.str);auto(w);w.advanceTo(120000);
  expect(w.combatState().actors[1].health).toBe(0);expect(w.snapshot().autoAttacks).toEqual({});
  const last=damage(w).at(-1)!.at;expect(w.snapshot().core.events.filter(e=>e.type==='death')).toHaveLength(1);expect(last).toBeLessThan(120000);
 });
 it('same seed and absolute commands replay identically across arbitrary advance partitions',()=>{
  const a=world(SIX_PRESETS.luk),b=world(SIX_PRESETS.luk);auto(a);auto(b);a.advanceTo(20000);
  for(let t=7;t<20000;t+=137)b.advanceTo(t);b.advanceTo(20000);expect(a.snapshot()).toEqual(b.snapshot());
 });
 it('high totals preserve reaction floors; no stat modifies GCD, CD, lock or source identity',()=>{
  const d=structuredClone(profile().derived);d.totalStats.agi=1000000;d.totalStats.dex=1000000;d.hardDef=1000000;d.softDef=0;
  const traits=sixTraits(d);expect(traits.attackMs).toBeGreaterThanOrEqual(1000);expect(sixCastMs(2000,traits.castHasteBp)).toBeGreaterThanOrEqual(800);expect(traits.physicalReductionBp).toBeLessThan(2000);
  expect(sixCastMs(0,1500)).toBe(0);expect(sixCastMs(100,1500)).toBe(800);
  const skills=sixSkillsFor('a',profile(SIX_PRESETS.dex));expect(skills.find(s=>s.name==='interrupt')).toMatchObject({gcdMs:0,cooldownMs:10000,effects:[{type:'interrupt',lockMs:4000}]});
  const old=new StudyWorld({actors:[{id:'a',profile:profile(),team:1,position:[24000,14000]},{id:'b',profile:profile(),team:2,position:[26000,14000]}]});
  expect(old.snapshot().mode).toBe('rh:mode/arch-study/v1');expect(old.snapshot().rng).toEqual({seed:1,combatCounter:0});expect(send(old,{type:'auto',actorId:'a',targetId:'b',enabled:true}).ok).toBe(false);
 });
 it('locks applied builds while running or paused and rejects invalid rebind atomically',()=>{
  const s=new GreyboxSession('magician',true);expect(s.applyBuild('magician',SIX_PRESETS.dex).ok).toBe(true);
  const before=s.snapshot();expect(s.applyBuild('magician',{...low,dex:99}).ok).toBe(false);expect(s.snapshot()).toEqual(before);
  s.start();expect(s.applyBuild('swordsman',SIX_PRESETS.str).ok).toBe(false);s.pause();expect(s.applyBuild('swordsman',SIX_PRESETS.str).ok).toBe(false);
 });
 it('mapped companion and player interrupt use the same legal skillbook, cost and lock',()=>{
  const s=new GreyboxSession('swordsman',true);s.start();s.frame(0);s.orderCompanion();
  for(let t=100;t<=2100;t+=100)s.frame(t);
  expect(s.snapshot().world.core.actors.find(a=>a.id==='enemy')!.schoolLocks.frost).toBe(6100);
  expect(s.snapshot().world.core.actors.find(a=>a.id==='companion')!.resource).toBe(900);
 });
 it('mapped session stays deterministic at 30/60/144 Hz and pause does not charge a swing',()=>{
  const run=(hz:number)=>{const s=new GreyboxSession('swordsman',true);s.applyBuild('swordsman',SIX_PRESETS.luk);s.start();s.frame(0);s.toggleAuto();for(let i=1;i<=hz*10;i++)s.frame(i*1000/hz);return s.snapshot().world;};
  expect(run(30)).toEqual(run(60));expect(run(144)).toEqual(run(60));
  const s=new GreyboxSession('swordsman',true);s.start();s.frame(0);s.toggleAuto();s.frame(100);s.pause();const before=s.snapshot().world;s.frame(60000);expect(s.snapshot().world).toEqual(before);s.start();s.frame(100000);expect(s.snapshot().world).toEqual(before);
 });
});
