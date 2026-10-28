import { describe,it,expect } from 'vitest';
import { CLASS_CATALOG as C } from '../../src/config/classes';
import { freezeClassProfile,classKit,classResourcePolicy,type ClassJob } from '../../src/systems/classes/profile';
import { PvpCombat } from '../../src/systems/pvp';
const stats={str:1,agi:1,vit:1,int:1,dex:1,luk:1};
const issue=(job:ClassJob,baseLevel=20)=>freezeClassProfile({job,stats,baseLevel,jobLevel:10});
function setup(job:ClassJob){const p=issue(job),kit=classKit('player',p);const q=issue('barbarian');const foe=classKit('enemy',q);const combat=new PvpCombat({rulesVersion:'RH-CLASSES-v1',actors:[{id:'player',name:'P',maxHealth:3000,maxResource:1000,classPolicy:p.resourcePolicy},{id:'enemy',name:'E',maxHealth:3000,maxResource:1000,classPolicy:q.resourcePolicy}],skills:[...kit,...foe]});return {combat,kit,cast:(key:string)=>combat.execute({type:'cast',actorId:'player',skillId:'rh:duel/v1/player/'+key,targetId:kit.find(s=>s.key===key)!.target==='self'?'player':'enemy'}),actor:(id='player')=>combat.snapshot().actors.find(a=>a.id===id)!};}
describe('five class issuance',()=>{
 for(const job of Object.keys(C.jobs) as ClassJob[])for(const level of [10,15,20])it(job+' level '+level,()=>{const p=issue(job,level);expect(Object.isFrozen(p.derived.totalStats)).toBe(true);expect(p.ledger.spent).toBe(0);expect(p.ledger.remaining).toBe(p.ledger.budget);expect(p.derived.maxHp).toBe(Math.floor(C.growth.stages[level as 10|15|20][job].hp*1.01));expect(classResourcePolicy(p)).toBe(p.resourcePolicy);const kit=classKit('player',p);expect(kit).toHaveLength(10);expect(new Set(kit.map(s=>s.hotkey)).size).toBe(10);expect(kit.every(s=>s.id.startsWith('rh:duel/v1/player/'))).toBe(true);expect(()=>setup(job)).not.toThrow();});
 it('rejects unsupported levels, extra fields, forged profiles and pet principal IDs',()=>{for(const baseLevel of [0,11,19,21,NaN])expect(()=>issue('druid',baseLevel)).toThrow();expect(()=>freezeClassProfile({job:'druid',stats,baseLevel:20,jobLevel:10,hp:1})).toThrow();expect(()=>classKit('player',{...issue('druid')})).toThrow();expect(()=>classKit('player_pet',issue('druid'))).toThrow();});
 it('rejects overspending and prototype job names',()=>{expect(()=>freezeClassProfile({job:'druid',stats:{...stats,int:99},baseLevel:10,jobLevel:10})).toThrow();expect(()=>freezeClassProfile({job:'toString',stats,baseLevel:10,jobLevel:10})).toThrow();});
 it('issues independent skill copies',()=>{const p=issue('assassin'),a=classKit('p',p);a[0].cost=999;expect(classKit('p',p)[0].cost).not.toBe(999);});
});

describe('summon lifetime safety',()=>{
 it('replacement invalidates a pending cast bound to old pet generation',()=>{
 const p=issue('necromancer'),kit=classKit('player',p);const summon=kit.find(s=>s.key==='summon')!;summon.castMs=0;summon.gcdMs=0;summon.cooldownMs=0;summon.cost=0;
 const bolt={...kit.find(s=>s.key==='boneSpear')!,id:'rh:duel/v1/enemy/bolt',castMs:2000,cost:100};
 const c=new PvpCombat({rulesVersion:'RH-CLASSES-v1',actors:['player','enemy'].map(id=>({id,name:id,maxHealth:3000,maxResource:1000,classPolicy:p.resourcePolicy})),skills:[summon,bolt]});
 c.execute({type:'cast',actorId:'player',skillId:summon.id});c.execute({type:'cast',actorId:'enemy',skillId:bolt.id,targetId:'player_pet'});c.advanceTo(1000);c.execute({type:'cast',actorId:'player',skillId:summon.id});c.advanceTo(2000);
 const state=c.snapshot();expect(state.actors[1].resource).toBe(1000);expect(state.actors[2].generation).toBe(2);expect(state.events.some(e=>e.type==='cast-failed'&&e.detail==='target-generation')).toBe(true);
 });
 it('a dead caster periodic damage persists without resurrecting its pet',()=>{
 const p=issue('necromancer'),kit=classKit('player',p);const dot=kit.find(s=>s.key==='corruption')!;dot.castMs=0;dot.gcdMs=0;
 const summon=kit.find(s=>s.key==='summon')!;summon.castMs=0;summon.gcdMs=0;
 const kill={...dot,id:'rh:duel/v1/enemy/kill',cost:0,effects:[{type:'damage' as const,amount:5000,damageKind:'physical' as const}]};
 const c=new PvpCombat({rulesVersion:'RH-CLASSES-v1',actors:['player','enemy'].map(id=>({id,name:id,maxHealth:3000,maxResource:1000,classPolicy:p.resourcePolicy})),skills:[dot,summon,kill]});
 c.execute({type:'cast',actorId:'player',skillId:summon.id});c.execute({type:'cast',actorId:'player',skillId:dot.id,targetId:'enemy'});c.execute({type:'cast',actorId:'enemy',skillId:kill.id,targetId:'player'});c.advanceTo(8000);
 const a=c.snapshot().actors;expect(a[0].health).toBe(0);expect(a[2].health).toBe(0);expect(a[1].health).toBeLessThan(3000);
 });
});


describe('weapon-delivered poison',()=>{
 for(const outcome of ['miss','dodge','parry','hit'] as const)it(outcome+' applies slow only on positive damage',()=>{
 const p=issue('assassin'),kit=classKit('player',p);const c=new PvpCombat({rulesVersion:'RH-CLASSES-v1',actors:['player','enemy'].map(id=>({id,name:id,maxHealth:1000,maxResource:1000,classPolicy:p.resourcePolicy})),skills:kit,damagePolicy:()=>({outcome,amount:outcome==='hit'?100:0})});
 expect(c.execute({type:'cast',actorId:'player',skillId:'rh:duel/v1/player/poison',targetId:'enemy'}).ok).toBe(true);expect(c.movementMultiplier('enemy')).toBe(outcome==='hit'?.5:1);
 });
});


describe('class integration and boundary guards',()=>{
 it('lifesteal heals only actual lethal loss',()=>{
 const p=issue('necromancer'),skills=classKit('player',p);const drain=skills.find(s=>s.key==='drain')!;drain.castMs=0;drain.effects=[{type:'lifesteal',amount:500,damageKind:'magical',healRatio:.5}];
 const hit={...drain,id:'rh:duel/v1/enemy/hit',cost:0,effects:[{type:'damage' as const,amount:100,damageKind:'physical' as const}]};
 const c=new PvpCombat({rulesVersion:'RH-CLASSES-v1',actors:[{id:'player',name:'p',maxHealth:1000,maxResource:1000,classPolicy:p.resourcePolicy},{id:'enemy',name:'e',maxHealth:30,maxResource:1000,classPolicy:p.resourcePolicy}],skills:[drain,hit]});
 expect(c.execute({type:'cast',actorId:'enemy',skillId:hit.id,targetId:'player'}).ok).toBe(true);expect(c.execute({type:'cast',actorId:'player',skillId:drain.id,targetId:'enemy'}).ok).toBe(true);
 expect(c.snapshot().actors.map(a=>a.health)).toEqual([915,0]);
 });
 it('controlled pet cannot attack until hard control expires',()=>{
 const p=issue('necromancer'),kit=classKit('player',p),stun={id:'rh:duel/v1/enemy/stun',name:'fixture',target:'enemy' as const,school:['physical'],castMs:0,gcdMs:0,cooldownMs:0,cost:0,prevention:'none' as const,interruptible:false,effects:[{type:'control' as const,group:'stun',durationMs:5000}]};
 const c=new PvpCombat({rulesVersion:'RH-CLASSES-v1',actors:['player','enemy'].map(id=>({id,name:id,maxHealth:3000,maxResource:1000,classPolicy:p.resourcePolicy})),skills:[...kit,stun]});
 c.execute({type:'cast',actorId:'player',skillId:'rh:duel/v1/player/summon'});c.advanceTo(2000);c.execute({type:'cast',actorId:'player',skillId:'rh:duel/v1/player/command',targetId:'enemy'});c.execute({type:'cast',actorId:'enemy',skillId:stun.id,targetId:'player_pet'});c.advanceTo(6999);
 expect(c.snapshot().actors.find(a=>a.id==='enemy')!.health).toBe(3000);c.advanceTo(9000);expect(c.snapshot().actors.find(a=>a.id==='enemy')!.health).toBeLessThan(3000);
 });
 it('rejects malformed class damage kind instead of falling back to old effect',()=>{const p=issue('druid'),kit=classKit('player',p);(kit[0].effects[0] as unknown as {damageKind:string}).damageKind='invalid';expect(()=>new PvpCombat({rulesVersion:'RH-CLASSES-v1',actors:[{id:'player',name:'p',maxHealth:1000,maxResource:1000,classPolicy:p.resourcePolicy}],skills:kit})).toThrow();});
});

describe('class combat rules',()=>{
 it('rage builders work at cap and cannot spend unavailable rage',()=>{const {combat,cast,actor}=setup('barbarian');expect(cast('smash')).toEqual({ok:false,reason:'resource'});for(let i=0;i<10;i++){expect(cast('cleave').ok).toBe(true);combat.advanceTo((i+1)*1500);}expect(actor().resource).toBe(1000);});
 it('energy regenerates on the integer clock and respects cap',()=>{const {combat,cast,actor}=setup('assassin');expect(cast('pierce').ok).toBe(true);const before=actor().resource;combat.advanceTo(999);expect(actor().resource).toBe(before);combat.advanceTo(1000);expect(actor().resource).toBe(Math.min(1000,before+100));});
 it('finisher is atomic and target changes reset combo',()=>{const {combat,cast,actor}=setup('assassin');expect(cast('eviscerate')).toEqual({ok:false,reason:'secondary'});expect(actor().resource).toBe(1000);expect(cast('pierce').ok).toBe(true);expect(actor().classState!.secondary).toBe(1);combat.setTarget('player','other');expect(actor().classState!.secondary).toBe(0);});
 it('bear form gates skills without resetting health or cooldowns',()=>{const {combat,cast,actor}=setup('druid');expect(cast('maul')).toEqual({ok:false,reason:'form'});expect(cast('form').ok).toBe(true);expect(actor().classState!.form).toBe('bear');const hp=actor().health;combat.advanceTo(1500);expect(cast('wrath')).toEqual({ok:false,reason:'form'});expect(cast('maul').ok).toBe(true);expect(actor().health).toBe(hp);expect(actor().cooldowns['rh:duel/v1/player/form']).toBeGreaterThan(0);});
 it('periodic damage includes final tick and expires',()=>{const {combat,cast,actor,kit}=setup('necromancer');expect(cast('corruption').ok).toBe(true);const effect=kit.find(s=>s.key==='corruption')!.effects[0] as {durationMs:number;intervalMs:number;amount:number};combat.advanceTo(effect.durationMs+kit.find(s=>s.key==='corruption')!.castMs);expect(actor('enemy').health).toBe(3000-Math.round(effect.amount)*effect.durationMs/effect.intervalMs);expect(actor('enemy').classAuras).toEqual([]);});
 it('root changes movement but not casting permission',()=>{const {combat,cast,actor}=setup('druid');expect(cast('roots').ok).toBe(true);combat.advanceTo(2000);expect(actor('enemy').classAuras!.some(a=>a.kind==='root')).toBe(true);expect(combat.movementMultiplier('enemy')).toBe(0);expect(combat.execute({type:'cast',actorId:'enemy',skillId:'rh:duel/v1/enemy/cleave',targetId:'player'}).ok).toBe(true);});
 it('stealth blocks target acquisition and outgoing damage reveals',()=>{const {combat,cast}=setup('assassin');expect(cast('stealth').ok).toBe(true);expect(combat.isVisible('player')).toBe(false);expect(combat.execute({type:'cast',actorId:'enemy',skillId:'rh:duel/v1/enemy/cleave',targetId:'player'})).toEqual({ok:false,reason:'target-hidden'});combat.advanceTo(1500);expect(cast('pierce').ok).toBe(true);expect(combat.isVisible('player')).toBe(true);});
 it('summons one generation and pet order attacks on its clock',()=>{const {combat,cast,actor}=setup('necromancer');expect(cast('command')).toEqual({ok:false,reason:'pet-missing'});expect(cast('summon').ok).toBe(true);combat.advanceTo(2000);const pet=actor('player_pet');expect(pet.generation).toBe(1);expect(cast('command').ok).toBe(true);combat.advanceTo(pet.pet!.nextAttack);expect(actor('enemy').health).toBeLessThan(3000);combat.advanceTo(32000);expect(cast('summon').ok).toBe(true);combat.advanceTo(34000);expect(actor('player_pet').generation).toBe(2);expect(combat.snapshot().actors.filter(a=>a.pet)).toHaveLength(1);});
});
