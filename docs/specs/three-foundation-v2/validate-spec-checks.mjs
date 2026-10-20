// Author-side design arithmetic / configuration tests, not CombatCore or IndexedDB tests.
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
const cfg=JSON.parse(fs.readFileSync(new URL('./candidate-config.json',import.meta.url)));
const model=await import('./design-checks.mjs');

test('revised candidate stays unapproved and identifies its predecessor',()=>{
 assert.equal(cfg.specVersion,'RH-FOUNDATION-SPEC/0.2.2');
 assert.equal(cfg.releaseEnabled,false);
 assert.equal(cfg.selectedProductProfile,null);
 assert.equal(cfg.revision.predecessorVersion,'RH-FOUNDATION-SPEC/0.1.0');
 assert.equal(cfg.revision.previousCandidateVersion,'RH-FOUNDATION-SPEC/0.2.1');
 assert.equal(cfg.revision.ownerApproval,'PENDING');
 assert.equal(cfg.revision.authorFixStatus,'FIXED_BY_AUTHOR_PENDING_REVIEW');
 assert.equal(cfg.revision.independentReview,'PENDING_FOR_0.2.2');
 assert.deepEqual(cfg.revision.authorFixedFindings,['round03-GD-T1']);
 assert.equal(cfg.profileRebind.requiresNoPendingDurableBatch,true);
 for(const name of ['README.md','SPEC.md','CONTRACTS.md','ROADMAP.md','SOURCES.md','F1-ACCEPTANCE.md','REVIEW-STATUS.md','CHANGES.md']){
  const text=fs.readFileSync(new URL('./'+name,import.meta.url),'utf8');
  assert(text.includes('0.2.2'),name+' identifies current candidate');
 }
 for(const name of ['delivery-evidence.json','m0-evidence.json']){
  const evidence=JSON.parse(fs.readFileSync(new URL('./'+name,import.meta.url)));
  assert.equal(evidence.evidenceRole,'HISTORICAL_BASELINE_NOT_0.2.2_REVIEW',name);
  assert.equal(evidence.appliesAsCurrentReview,false,name);
 }
});
test('F1 suite covers complete kits and independent counterplay without reward',()=>{
 assert.equal(cfg.f1Acceptance.rewardsEnabled,false);
 assert.equal(new Set(cfg.f1Acceptance.cases.map(c=>c.id)).size,6);
 for(const tag of ['fake-cast','school-switch','control-burst','guard','cleanse','line-of-sight','companion-rescue'])assert(cfg.f1Acceptance.cases.some(c=>c.coverage.includes(tag)),tag);
 assert(cfg.f1Acceptance.kitSkillIds.every(id=>cfg.skills.some(s=>s.id===id)));
 assert.equal(new Set(cfg.f1Acceptance.kitSkillIds).size,12);
});
test('same-reward retry recovers receipt despite old expectedRevision',()=>{
 assert.equal(typeof model.rewardDecision,'function');
 const request={owner:'p',digest:'same',expectedRevision:7};
 assert.deepEqual(model.rewardDecision(request,{owner:'p',revision:8,writer:true,receipt:{digest:'same',id:'r'}}),{kind:'existing',id:'r'});
 assert.equal(model.rewardDecision(request,{owner:'p',revision:8,writer:true}).reason,'REVISION_CONFLICT');
});
test('receipt cannot bypass owner, lease or conflicting payload checks',()=>{
 assert.equal(typeof model.rewardDecision,'function');
 const r={owner:'p',digest:'same',expectedRevision:7};
 assert.equal(model.rewardDecision(r,{owner:'other',revision:8,writer:true,receipt:{digest:'same',id:'r'}}).reason,'OWNER_MISMATCH');
 assert.equal(model.rewardDecision(r,{owner:'p',revision:8,writer:false,receipt:{digest:'same',id:'r'}}).reason,'WRITER_LEASE');
 assert.equal(model.rewardDecision(r,{owner:'p',revision:8,writer:true,receipt:{digest:'different',id:'r'}}).reason,'REWARD_CONFLICT');
});
test('latest reward-bound carry replaces old checkpoint costs and caps without healing',()=>{
 assert.equal(typeof model.recoverCosts,'function');
 const checkpoint={hp:3704,mana:17890,cooldown:0};
 const carry={revision:8,hp:3200,mana:17190,cooldown:28000};
 assert.deepEqual(model.recoverCosts(checkpoint,carry,8,{hp:3999,mana:19999}),{hp:3200,mana:17190,cooldown:28000});
 assert.deepEqual(model.recoverCosts(checkpoint,carry,8,{hp:3000,mana:15000}),{hp:3000,mana:15000,cooldown:28000});
 assert.throws(()=>model.recoverCosts(checkpoint,null,8,{hp:3999,mana:19999}),/RECOVERY_CARRY_MISSING/);
 assert.throws(()=>model.recoverCosts(checkpoint,{...carry,revision:7},8,{hp:3999,mana:19999}),/RECOVERY_CARRY_MISSING/);
});
test('all authoritative F1 event categories have a unique phase',()=>{
 const phases=cfg.eventOrdering?.phases??[];
 assert.equal(new Set(phases.map(p=>p.order)).size,7);
 const kinds=phases.flatMap(p=>p.kinds);
 for(const k of ['expire','regen','decay','movement','launch','autoAttack','impact','respawn','aiCommand','externalCommand'])assert.equal(kinds.filter(x=>x===k).length,1,k);
 assert.equal(cfg.eventOrdering.sameTimestampBackScheduling,'REJECT_PHASE_REGRESSION');
});
test('configured mana regen phase precedes launch in the paper counterexample',()=>{
 assert.equal(typeof model.manaLaunch,'function');
 assert.deepEqual(model.manaLaunch(100,100,200,cfg.eventOrdering),{launched:true,mana:0});
});
test('boundedInt uses the actual nonzero generator domain and a real rejection',()=>{
 assert.equal(typeof model.boundedFromRaw,'function');
 assert.deepEqual(model.boundedFromRaw([4294967295,1],2),{value:0,consumed:2});
 assert.deepEqual(model.boundedFromRaw([2],2),{value:1,consumed:1});
 assert.throws(()=>model.boundedFromRaw([0],2),/RAW_DOMAIN/);
 assert.throws(()=>model.boundedFromRaw([1],4294967296),/BOUND_DOMAIN/);
 assert.throws(()=>model.boundedFromRaw([4294967295],2),/NEED_MORE_RAW/);
});
test('category and named target probabilities differ, with literal tail expectations',()=>{
 assert.equal(typeof model.dropReport,'function');
 const report=model.dropReport(cfg);
 const card=report.find(r=>r.itemId==='rh:card/01');
 assert.equal(card.denominator,6000);
 assert.equal(card.P50,4159);
 assert.equal(card.P90,13815);
 assert.equal(card.P99,27629);
 assert(Math.abs(card.noDropByHours['100']-0.2231022695)<0.000001);
 assert.equal(report.filter(r=>r.category==='card').length,12);
});
test('same ruleset profile can reward PvE but never frozen training mode',()=>{
 assert.equal(typeof model.rewardEligibility,'function');
 assert.equal(model.rewardEligibility(cfg,{profile:'RH-F1-candidate',mode:'training',modeFrozen:true}),false);
 assert.equal(model.rewardEligibility(cfg,{profile:'RH-F1-candidate',mode:'pve',modeFrozen:true}),true);
 assert.equal(model.rewardEligibility(cfg,{profile:'RH-F1-candidate',mode:'pve',modeFrozen:false}),false);
});
test('death is durable before publication and reload retains zero HP without other rewards',()=>{
 assert.equal(typeof model.deathCommit,'function');
 assert(cfg.recovery.requiredDurableMutations.includes('death'));
 const old={revision:8,hp:3200,mana:17190,cooldown:28000};
 const saved=model.deathCommit(old,true);
 assert.equal(saved.carry.revision,9);assert.equal(saved.publishedDeath,true);
 assert.equal(model.recoverCosts({},saved.carry,9,{hp:3999,mana:19999}).hp,0);
 const failed=model.deathCommit(old,false);
 assert.equal(failed.publishedDeath,false);assert.equal(failed.carry,old);
});
test('F1 world active permits safe out-of-combat rebind without relaxing source studies',()=>{
 assert.equal(typeof model.canRebind,'function');
 const c={sessionState:'active',inCombat:false,casting:false,pendingEffect:false,pendingDurableBatch:false};
 assert.equal(model.canRebind('RH-F1-candidate',c),true);
 assert.equal(model.canRebind('RH-F1-candidate',{...c,inCombat:true}),false);
 assert.equal(model.canRebind('RH-F1-candidate',{...c,casting:true}),false);
 assert.equal(model.canRebind('RH-F1-candidate',{...c,pendingEffect:true}),false);
 for(const profile of ['RO-LEGACY','AC-P1B','RO-PVP-Q1/v1']){
  assert.equal(model.canRebind(profile,c),false,profile+' active stays locked');
  assert.equal(model.canRebind(profile,{...c,sessionState:'created'}),true,profile+' safe created');
 }
 assert.equal(model.canRebind('RH-F1-candidate',{...c,sessionState:'created'}),true);
 for(const sessionState of ['finished','closed'])assert.equal(model.canRebind('RH-F1-candidate',{...c,sessionState}),false);
});
test('pending durable batch locks otherwise safe F1 rebind (GD-T1)',()=>{
 const c={inCombat:false,casting:false,pendingEffect:false,pendingDurableBatch:true};
 for(const sessionState of ['active','created'])assert.equal(model.canRebind('RH-F1-candidate',{...c,sessionState}),false,sessionState+' pendingDurableBatch must lock');
});
test('F1 stun fixes exact reset boundary and explicitly separates creature policy',()=>{
 assert.equal(typeof model.stunDuration,'function');
 assert.equal(model.stunDuration(cfg.drPolicies.player,1,3000,18000),1500);
 assert.equal(model.stunDuration(cfg.drPolicies.player,1,3000,18001),3000);
 assert.equal(model.stunDuration(cfg.drPolicies.player,1,3000,45000),3000);
 assert.equal(model.stunDuration(cfg.drPolicies.player,3,3000,18000),0);
 assert.notEqual(cfg.drPolicies.player.id,cfg.drPolicies.creature.id);
});
test('long-tail net-income scenarios include costs and disclose the power-growth cap',()=>{
 assert.equal(typeof model.progressReport,'function');
 const report=model.progressReport(cfg);
 const low=report.find(r=>r.hours===100&&r.killsPerHour===45);
 assert.equal(low.netCurrency,15000);
 assert.equal(low.regularPowerCapReached,true);
 assert.equal(cfg.longTail.powerGrowthAfterCatalogCap,false);
});
