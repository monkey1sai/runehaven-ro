import { describe, expect, it } from 'vitest';
import { PvpCombat, type SkillDefinition } from '../../src/systems/pvp';
import { freezeProfile } from '../../src/systems/archStudy/profile';
import { SpatialStudy } from '../../src/systems/archStudy/space';
import { SIX_PRESETS } from '../../src/config/sixStatPvp';
import type { DuelKey } from '../../src/config/duel';
import { DuelWorld } from '../../src/systems/duel/world';
import { DuelAI } from '../../src/systems/duel/ai';
import { duelId, duelKit, resourceMax } from '../../src/systems/duel/kit';
import { compareBout, compareMatrix } from '../../src/systems/duel/comparison';
import { DuelSession } from '../../src/ui/duel/session';
const profile=(job:'swordsman'|'magician'='swordsman',preset:keyof typeof SIX_PRESETS='str')=>freezeProfile({job,stats:SIX_PRESETS[preset]});
const world=(job:'swordsman'|'magician'='swordsman')=>new DuelWorld({player:profile(job),enemy:profile('magician','int'),enemyAI:null});
const actor=(w:DuelWorld,id='player')=>w.snapshot(false).core.actors.find(a=>a.id===id)!;
const cast=(w:DuelWorld,id:'player'|'enemy',key:DuelKey)=>w.command(id,{type:'cast',key});
describe('duel kits and resource recovery',()=>{
 it('issues eight sword and nine mage skills plus basic; rejects forged profiles',()=>{
  expect(duelKit('player',profile())).toHaveLength(9);expect(duelKit('player',profile('magician'))).toHaveLength(10);
  expect(()=>duelKit('player',structuredClone(profile()))).toThrow('Unissued');
  expect(resourceMax(profile('magician','int'))).toBeGreaterThan(resourceMax(profile('magician','str')));
 });
 it('keeps exact skill ownership, rejects full recovery with no cooldown, restores to cap only on launch',()=>{
  const w=world();expect(cast(w,'player','recover')).toEqual({ok:false,reason:'resource-full'});
  expect(actor(w).cooldowns).toEqual({});expect(cast(w,'player','frost').ok).toBe(false);
  cast(w,'player','break');cast(w,'player','recover');expect(actor(w).resource).toBe(800);
  const end=actor(w).cast!.endsAt;w.advanceTo(end-1);expect(actor(w).resource).toBe(800);w.advanceTo(end);expect(actor(w).resource).toBe(1000);
  expect(w.snapshot().core.events.find(e=>e.type==='resource-restored')?.detail).toBe('200');
 });
 it('manual, movement and interrupt cancellation never restore resources',()=>{
  for(const reason of ['manual','move','interrupt']){const w=world();cast(w,'player','break');cast(w,'player','recover');
   if(reason==='manual')w.command('player',{type:'cancel'});
   if(reason==='move')w.command('player',{type:'move',direction:[-1,0]});
   if(reason==='interrupt')cast(w,'enemy','interrupt');
   w.advanceTo(2000);expect(actor(w).resource).toBe(800);expect(w.snapshot().core.events.some(e=>e.type==='resource-restored')).toBe(false);
  }
 });
 it('rejects invalid/enemy resource effects and owns an immutable actor cap',()=>{
  const a={id:'a',name:'a',maxHealth:100,maxResource:100};
  const s:SkillDefinition={id:'recover',name:'recover',target:'self',school:['arcane'],castMs:0,gcdMs:0,cooldownMs:0,cost:0,prevention:'silence',interruptible:false,effects:[{type:'resource',amount:20}]};
  expect(()=>new PvpCombat({actors:[a],skills:[{...s,target:'enemy'}]})).toThrow();
  expect(()=>new PvpCombat({actors:[a],skills:[{...s,effects:[{type:'resource',amount:NaN}]}]})).toThrow();
  const core=new PvpCombat({actors:[a],skills:[s]});a.maxResource=1000;expect(core.execute({type:'cast',actorId:'a',skillId:'recover'})).toEqual({ok:false,reason:'resource-full'});
 });
});
describe('duel movement and counterplay',()=>{
 it('sweeps around actors/pillars/bounds, never mutating a preview',()=>{
  const s=new SpatialStudy([{id:'a',position:[24000,14000]},{id:'b',position:[26000,14000]}]);
  expect(s.previewShift('a',[1,0],4000)).toEqual([25200,14000]);expect(s.snapshot().positions.a).toEqual([24000,14000]);
  expect(s.shift('a',[1,0],4000)).toEqual([25200,14000]);expect(s.previewShift('a',[1,0],4000)).toBeUndefined();
  expect(s.previewShift('a',[0,1],4000)).toEqual([25200,14600]);
  const b=new SpatialStudy([{id:'a',position:[400,400]}]);expect(b.previewShift('a',[-1,0],4000)).toBeUndefined();
 });
 it('only launched shifts move; blocked path/cooldown/casting consume no extra cost',()=>{
  const w=world();expect(cast(w,'player','shift').ok).toBe(true);expect(w.snapshot().positions.player).toEqual([25200,14000]);expect(actor(w).resource).toBe(900);
  const before=w.snapshot();expect(cast(w,'player','shift').ok).toBe(false);expect(w.snapshot()).toEqual(before);
  const m=world('magician');cast(m,'player','frost');expect(cast(m,'player','shift')).toEqual({ok:false,reason:'casting'});expect(m.snapshot().positions.player).toEqual([24000,14000]);
 });
 it('empty interrupts pay cost and fake cast permits a school swap',()=>{
  const w=world('magician');cast(w,'player','frost');w.advanceTo(600);w.command('player',{type:'cancel'});cast(w,'enemy','interrupt');
  expect(actor(w,'enemy').resource).toBe(resourceMax(profile('magician','int'))-100);
  expect(w.snapshot().core.events.some(e=>e.type==='interrupt-missed')).toBe(true);expect(cast(w,'player','fire').ok).toBe(true);
 });
 it('real interrupts lock only the interrupted school and preserve the other school',()=>{
  const w=world('magician');cast(w,'player','frost');cast(w,'enemy','interrupt');
  expect(actor(w).schoolLocks.frost).toBe(4000);expect(cast(w,'player','frost').reason).toBe('school-locked');expect(cast(w,'player','fire').ok).toBe(true);
 });
 it('release clears hard control while DR remains; burst and guard multiply at damage resolution',()=>{
  const w=world();cast(w,'player','control');expect(actor(w,'enemy').auras[0].kind).toBe('control');
  expect(cast(w,'enemy','release').ok).toBe(true);expect(actor(w,'enemy').auras).toHaveLength(0);expect(actor(w,'enemy').dr[0]).toMatchObject({level:1,activeCount:0,resetAt:0});
  w.advanceTo(1500);cast(w,'player','burst');cast(w,'enemy','guard');const hp=actor(w,'enemy').health;cast(w,'player','break');
  const base=world();cast(base,'player','break');const normal=Number(base.snapshot().core.events.find(e=>e.type==='damage')!.detail);
  expect(Math.abs((hp-actor(w,'enemy').health)-normal*.75)).toBeLessThanOrEqual(1);
 });
 it('moving out of LOS invalidates an in-flight spell without charging launch cost',()=>{
  const w=world('magician');cast(w,'enemy','frost');w.command('player',{type:'move',direction:[0,1]});w.advanceTo(2200);
  expect(w.snapshot().core.events.find(e=>e.type==='cast-failed')?.detail).toBe('line-of-sight');expect(actor(w,'enemy').resource).toBe(resourceMax(profile('magician','int')));
 });
});
describe('bounded AI perception and scheduling',()=>{
 it('exposes no enemy resource/cooldowns and deeply freezes observed data',()=>{
  const w=world();const o=w.observe('enemy');expect(Object.isFrozen(o.enemy!.position)).toBe(true);expect(Object.keys(o.enemy!)).toEqual(['position','healthRatio','auras','cast']);
  w.command('player',{type:'move',direction:[0,1]});w.advanceTo(1000);expect(w.observe('enemy').enemy).toBeNull();
 });
 it('commits an interrupt decision before delay and allows a real empty interrupt',()=>{
  const w=world('magician'),ai=new DuelAI('aggressive');cast(w,'player','frost');
  expect(ai.tick(w.observe('enemy'))).toBeNull();expect(ai.snapshot().pending).toMatchObject({action:{type:'cast',key:'interrupt'},perceivedAt:0,due:300});
  w.advanceTo(100);w.command('player',{type:'cancel'});expect(ai.tick(w.observe('enemy'))).toBeNull();w.advanceTo(300);
  const decision=ai.tick(w.observe('enemy'))!;w.command('enemy',decision.action);expect(w.snapshot().core.events.some(e=>e.type==='interrupt-missed')).toBe(true);
 });
 it('expires hidden last-seen coordinates after 1000 ms',()=>{
  const w=world(),ai=new DuelAI('aggressive');ai.tick(w.observe('enemy'));w.command('player',{type:'move',direction:[0,1]});w.advanceTo(1000);
  const due=ai.tick(w.observe('enemy'));if(due)w.command('enemy',due.action);w.advanceTo(1400);ai.tick(w.observe('enemy'));
  expect(ai.snapshot().pending?.reason).toContain('固定路點');
 });
 it('produces distinct aggressive, defensive movement and deceptive cancellation traces',()=>{
  const rows=(['aggressive','defensive','deceptive'] as const).map(style=>compareBout('magician','magician','int',style));
  expect(rows[1].snapshot.actions.some(e=>e.actorId==='enemy'&&e.type==='move'&&e.detail!=='0,0')).toBe(true);
  expect(rows[2].snapshot.core.events.some(e=>e.actorId==='enemy'&&e.type==='cast-cancelled'&&e.detail==='manual')).toBe(true);
  expect(rows[0].snapshot.core.events.filter(e=>e.actorId==='enemy'&&e.type==='cast-cancelled'&&e.detail==='manual')).toHaveLength(0);
  expect(rows.map(r=>r.snapshot.rng.combatCounter).every(n=>Number.isInteger(n))).toBe(true);
 });
 it('uses only its own position for a low-health retreat toward the pillar flank',()=>{
  const w=world(),ai=new DuelAI('defensive'),o=structuredClone(w.observe('enemy'));
  o.self.health=Math.floor(o.maxHealth*.2);o.auto=true;o.self.cooldowns[duelId('enemy','guard')]=99999;
  ai.tick(o);expect(ai.snapshot().pending).toMatchObject({action:{type:'move',direction:[-1,0]},reason:'低血撤向柱側掩體'});
  const hidden=structuredClone(o);hidden.now=500;hidden.enemy=null;expect(ai.tick(hidden)?.action).toMatchObject({type:'move',direction:[-1,0],stopAt:[24000,14000]});
  hidden.now=600;hidden.position=[24000,14000];ai.tick(hidden);expect(ai.snapshot().pending?.action).toMatchObject({type:'move',direction:[0,1],stopAt:[24000,24000]});
 });
 it('reaches and stops at cover through real 20ms movement despite a 500ms reaction delay',()=>{
  const w=new DuelWorld({player:profile(),enemy:profile('magician','int'),enemyAI:null,positions:{player:[35000,14000],enemy:[26000,14000]}}),ai=new DuelAI('defensive');
  for(let time=0;time<=6000;time+=100){w.advanceTo(time);const o=structuredClone(w.observe('enemy'));o.self.health=Math.floor(o.maxHealth*.2);o.auto=true;o.self.cooldowns[duelId('enemy','guard')]=99999;const d=ai.tick(o);if(d)w.command('enemy',d.action);}
  expect(w.snapshot().positions.enemy).toEqual([24000,24000]);expect(w.snapshot().directions.enemy).toEqual([0,0]);
 });
 it('rejects off-axis/backward stop targets and clears a stop on pause/manual movement',()=>{
  const w=world();expect(w.command('player',{type:'move',direction:[-1,0],stopAt:[25000,14000]}).reason).toBe('move-stop');
  expect(w.command('player',{type:'move',direction:[-1,0],stopAt:[23000,15000]}).reason).toBe('move-stop');
  w.command('player',{type:'move',direction:[-1,0],stopAt:[23000,14000]});w.advanceTo(100);w.stopMovement();w.command('player',{type:'move',direction:[-1,0]});w.advanceTo(500);expect(w.snapshot().positions.player).toEqual([21500,14000]);
 });
 it('makes a deceptive swordsman retreat and shift back through legal commands',()=>{
  const row=compareBout('magician','swordsman','int','deceptive');
  expect(row.snapshot.actions.some(e=>e.actorId==='enemy'&&e.type==='move'&&e.detail==='1,0')).toBe(true);
  expect(row.snapshot.actions.some(e=>e.actorId==='enemy'&&e.type==='shift')).toBe(true);
  expect(row.snapshot.core.events.some(e=>e.actorId==='enemy'&&e.skillId===duelId('enemy','shift')&&e.type==='cast-launched')).toBe(true);
 });
});
describe('session and equal-cost benchmark',()=>{
 it('locks configuration during a round, pauses both movement and resumes without reset',()=>{
  const s=new DuelSession();expect(s.cast('break').reason).toBe('not-running');s.start();s.frame(0);s.cast('break');s.command({type:'move',direction:[-1,0]});s.frame(100);s.pause();
  expect(s.restart().reason).toBe('finish-or-abandon');const before=s.snapshot().world;s.frame(100000);expect(s.snapshot().world).toEqual(before);
  expect(before.directions).toEqual({player:[0,0],enemy:[0,0]});s.start();s.frame(200000);expect(s.snapshot().world).toEqual(before);s.frame(200020);expect(s.snapshot().world.core.now).toBe(120);
  s.abandon();expect(s.restart().ok).toBe(true);expect(s.snapshot().world.core.now).toBe(0);
 });
 it('is identical at 30/60/144 Hz including exact non-tick cast and auto deadlines',()=>{
  const run=(hz:number)=>{const s=new DuelSession({job:'magician',enemyJob:'swordsman',preset:'dex',style:'aggressive'});s.start();s.frame(0);s.cast('frost');s.command({type:'auto',enabled:true});for(let i=1;i<=hz*10;i++)s.frame(i*1000/hz);return s.snapshot();};
  expect(run(30)).toEqual(run(60));expect(run(144)).toEqual(run(60));
 });
 it('caps a round at 120 seconds or death and rejects later actions',()=>{
  const w=world();w.advanceTo(120000);expect(w.time).toBe(120000);expect(cast(w,'player','break').reason).toBe('ended');
  const s=new DuelSession();s.start();s.frame(0);for(let t=100;t<=120000;t+=100)s.frame(t);expect(s.snapshot().phase).toBe('ended');const before=s.snapshot();s.frame(1e9);expect(s.snapshot()).toEqual(before);
 });
 // This executes 19 full simulations; shared CI runners can exceed Vitest's 5s default.
 it('compares all 18 bouts at the same 135/139 cost, seed and policy; deterministic replay',()=>{
  const rows=compareMatrix('swordsman','magician');expect(rows).toHaveLength(18);expect(new Set(rows.map(r=>`${r.spent}/${r.budget}/${r.seed}`))).toEqual(new Set(['135/139/1']));
  expect(rows.every(r=>r.duration<=30000)).toBe(true);expect(rows[0]).toEqual(compareBout('swordsman','magician','str','aggressive'));
  expect(rows[0].snapshot.core.events.every(e=>!e.skillId||e.skillId.startsWith('rh:duel/v1/'))).toBe(true);
 },15000);
});
