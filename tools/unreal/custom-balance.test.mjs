import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {json,inventory,auditCase,pairRows,aggregatePairs,sourceInventory,attackBinding,castWindows,outcomeGroups} from './custom-balance.mjs';

const read=p=>readFileSync(fileURLToPath(new URL(p,import.meta.url)));
const config=json(read('../../unreal/Runehaven/SourceData/custom-comparison-v1.json'));
const catalog=json(read('../../unreal/Runehaven/SourceData/catalog.json'));
// Historical raw engine fixture exercises the reducer independently of the new runner.
const fixture=json(gunzipSync(read('../../docs/qa/unreal-duel-v2-20261023/comparison-396/cases/baseline-agi-swordsman-swordsman-aggressive-1.json.gz')));
const rows=()=>inventory(config).map(input=>({input,enemyHash:JSON.stringify(input.enemyInput),spent:135,abilities:{hp:2300,attackMs:1400},metrics:{effectiveDamage:100,effectiveTaken:200,paid:300,resourceLeft:700},outcome:'timeout',durationMs:120000}));

test('fixed inventory is360 unique and rejects changed seeds/cost',()=>{
  const all=inventory(config);assert.equal(all.length,360);assert.equal(new Set(all.map(x=>x.caseId)).size,360);
  const bad=structuredClone(config);bad.seeds[2]=20261023;assert.throws(()=>inventory(bad));
  const price=structuredClone(config);price.customBuilds.magician[1].stats[0]=2;assert.throws(()=>inventory(price));
});
test('raw historical events reconcile HP/resource and exact launched cast windows',()=>{
  const result=auditCase(fixture,catalog,30000);assert(result.diagnostic.actors.player.spent>0);assert(result.metrics.rawDamage>=result.metrics.effectiveDamage);
});

test('instant utility inside a pending cast preserves both exact windows',()=>{
  const issued={enemy:{skills:[{id:'fire',key:'fire',castMs:1493},{id:'interrupt',key:'interrupt',castMs:0}]}};
  const events=[{at:25700,type:'cast-started',actorId:'enemy',skillId:'fire'},
    {at:26100,type:'cast-started',actorId:'enemy',skillId:'interrupt'},
    {at:26100,type:'cast-launched',actorId:'enemy',skillId:'interrupt'},
    {at:27193,type:'cast-launched',actorId:'enemy',skillId:'fire'}];
  castWindows(events,issued);
  const timing=structuredClone(events);timing[3].at++;assert.throws(()=>castWindows(timing,issued));
  const cancelled=structuredClone(events);cancelled.splice(3,0,{at:26500,type:'cast-cancelled',actorId:'enemy',skillId:'fire'});assert.throws(()=>castWindows(cancelled,issued));
  const failed=structuredClone(events);failed[3].type='cast-failed';failed.push(...events.map(e=>({...e,at:e.at+10000})));castWindows(failed,issued);
});
test('reject tampered resource balances and skill timing/control templates',()=>{
  const bad=structuredClone(fixture);bad.core.actors[0].resource+=1;assert.throws(()=>auditCase(bad,catalog,30000));
  const floor=structuredClone(fixture);floor.playerIssued.traits.attackMs=catalog.six.attackFloorMs-1;assert.throws(()=>auditCase(floor,catalog,30000));
  const gcd=structuredClone(fixture);gcd.playerIssued.skills.find(s=>s.gcdMs>0).gcdMs=0;assert.throws(()=>auditCase(gcd,catalog,30000));
  const timing=structuredClone(fixture);const launch=timing.core.events.find(e=>e.type==='cast-launched');launch.at+=1;assert.throws(()=>auditCase(timing,catalog,30000));
});
test('equal stat sums cannot disguise nonlinear price or issued stat drift',()=>{
  const bad=structuredClone(fixture);bad.playerIssued.profile.ledger.spent=134;assert.throws(()=>auditCase(bad,catalog,30000));
  const wrong=structuredClone(fixture);wrong.playerIssued.profile.stats.str+=1;assert.throws(()=>auditCase(wrong,catalog,30000));
});
test('72 matched contexts yield288 pairs and separate24 style strata',()=>{
  const all=rows(),candidate=all.find(x=>x.input.preset==='custom-a');candidate.metrics.effectiveDamage+=25;
  const pairs=pairRows(all);assert.equal(pairs.length,288);assert.equal(pairs.filter(x=>x.delta.effectiveDamage===25).length,1);
  const groups=aggregatePairs(pairs);assert.equal(groups.length,24);assert(groups.every(g=>g.pairs===12));
});
test('missing/duplicate bouts and unequal cost or changed opponents fail closed',()=>{
  assert.throws(()=>pairRows(rows().slice(1)));
  const duplicate=rows();duplicate[1].input.caseId=duplicate[0].input.caseId;assert.throws(()=>pairRows(duplicate));
  const cost=rows();cost.find(x=>x.input.preset==='custom-a').spent=137;assert.throws(()=>pairRows(cost));
  const enemy=rows();enemy.find(x=>x.input.preset==='custom-a').enemyHash='different-profile';assert.throws(()=>pairRows(enemy));
  const context=rows();context.find(x=>x.input.preset==='custom-a').input.policy='different';assert.throws(()=>pairRows(context));
});
test('source binding rejects missing DLL/cpp, duplicates and attack content drift',()=>{
  const required=['Source/Runehaven/DuelRules.cpp','Source/Runehaven/DuelRules.h','Binaries/Win64/UnrealEditor-Runehaven.dll'];
  const sources=required.map(path=>({path}));sourceInventory(sources,required);
  assert.throws(()=>sourceInventory(sources.filter(s=>!s.path.endsWith('.dll')),required));
  assert.throws(()=>sourceInventory(sources.filter(s=>!s.path.endsWith('.cpp')),required));
  assert.throws(()=>sourceInventory([...sources,sources[0]],required));assert.throws(()=>sourceInventory([],required));
  attackBinding({mode:'v2',damage:2},{mode:'v2',damage:2});assert.throws(()=>attackBinding({mode:'v2',damage:2},{mode:'v2',damage:3}));
});

test('descriptive outcomes retain every bout and separate class/build/style',()=>{
  const all=rows();all[0].outcome='enemy-dead';all[1].outcome='player-dead';
  const groups=outcomeGroups(all);assert.equal(groups.length,30);assert(groups.every(g=>g.bouts===12));
  assert.equal(groups.reduce((n,g)=>n+g.outcomes['enemy-dead'],0),1);assert.equal(groups.reduce((n,g)=>n+g.outcomes['player-dead'],0),1);
  assert.equal(groups.reduce((n,g)=>n+g.outcomes.timeout,0),358);assert(groups.every(g=>g.meanDurationMs===120000));
  const bad=rows();bad[0].outcome='fault';assert.throws(()=>outcomeGroups(bad));
});
