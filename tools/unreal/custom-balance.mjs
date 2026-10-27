import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {diagnoseBout} from './duel-diagnostics.mjs';

export const hash = bytes => createHash('sha256').update(bytes).digest('hex').toUpperCase();
export const json = bytes => JSON.parse(bytes.toString(bytes[0] === 255 && bytes[1] === 254 ? 'utf16le' : 'utf8').replace(/^\uFEFF/, ''));
const names = ['str', 'agi', 'vit', 'int', 'dex', 'luk'];
const equal = (a,b,label) => assert.deepEqual(a,b,label);
const cost = stats => names.reduce((sum,k) => {assert(Number.isInteger(stats[k]) && stats[k]>=1 && stats[k]<=99); for(let v=1;v<stats[k];v++)sum+=Math.floor((v-1)/10)+2;return sum;},0);

export function sourceInventory(sources,required) {
  const paths=sources.map(x=>x.path.replaceAll('\\','/'));
  assert.equal(new Set(paths).size,paths.length,'Duplicate source path');
  equal([...paths].sort(),[...required].sort(),'Incomplete or unexpected source inventory');
}
export function attackBinding(recorded,current) { equal(recorded,current,'Attack rules differ'); }

export function inventory(config) {
  assert.equal(config.version,'RH-UE-CUSTOM-COMPARE-v1');assert.equal(config.durationMs,120000);assert.equal(config.expectedBouts,360);
  equal(config.jobs,['swordsman','magician']);equal(config.styles,['aggressive','defensive','deceptive']);equal(config.seeds,[1,7,42]);equal(config.statsOrder,names);
  const makeInput=(job,values)=>({job,stats:Object.fromEntries(names.map((n,i)=>[n,values[i]]))});
  const rows=[];
  for(const job of config.jobs) {
    equal(config.customBuilds[job].map(x=>x.id),['baseline','custom-a','custom-b','agi','dex']);
    for(const seed of config.seeds)for(const swappedSpawns of [false,true])for(const build of config.customBuilds[job])for(let styleIndex=0;styleIndex<3;styleIndex++)for(const enemy of config.jobs){
      assert.equal(build.stats.length,6);const playerInput=makeInput(job,build.stats);assert.equal(cost(playerInput.stats),135);
      const group=swappedSpawns?'custom-swapped':'custom',enemyStyle=config.styles[styleIndex];
      const enemyInput=makeInput(enemy,config.concentrated[enemy==='swordsman'?0:3].stats);
      rows.push({caseId:`${group}-${build.id}-${job}-${enemy}-${enemyStyle}-${seed}`,group,preset:build.id,enemyStyle,styleIndex,seed,swappedSpawns,playerInput,enemyInput});
    }
  }
  assert.equal(rows.length,360);assert.equal(new Set(rows.map(x=>x.caseId)).size,360);return rows;
}

function issuedGuard(issued,input,actor,catalog) {
  equal(issued.profile.stats,input.stats,'Issued input stats differ');assert.equal(issued.profile.job,input.job);
  equal(issued.profile.ledger,{budget:139,spent:135,remaining:4});assert.equal(cost(issued.profile.stats),135,'Nonlinear cost mismatch');
  const traits=issued.traits;assert(traits.attackMs>=catalog.six.attackFloorMs,'Attack floor violated');
  assert(Number.isFinite(issued.resourceMax)&&issued.resourceMax>0);
  const kit=catalog.jobs[input.job].kit;assert.equal(kit.length,issued.skills.length);
  for(const row of kit) {
    const matches=issued.skills.filter(s=>s.key===row.key);assert.equal(matches.length,1);const s=matches[0];
    assert.equal(s.id,`rh:duel/v1/${actor}/${row.key}`);
    if(row.baseCastMs===0)assert.equal(s.castMs,0);else assert(s.castMs>=catalog.six.castFloorMs&&s.castMs<=row.baseCastMs,'Cast floor/range violated');
    const expected=structuredClone(row.template);expected.id=s.id;expected.castMs=s.castMs;
    if(row.key==='basic')expected.cooldownMs=traits.attackMs;
    if(row.damageQuantity)for(const e of expected.effects)if(e.type==='damage')e.amount=issued.profile.quantities[row.damageQuantity]*row.damageCoefficient;
    equal(s,expected,'Skill GCD/CD/control/cost/template drift');
  }
}

export function castWindows(events,issued) {
  const started=new Map(),lastBasic=new Map();
  for(const e of events){
    const key=JSON.stringify([e.actorId,e.skillId]);
    if(e.type==='cast-started'){assert(!started.has(key),'Duplicate pending cast');started.set(key,e.at);}
    if(e.type==='cast-cancelled'||e.type==='cast-failed')started.delete(key);
    if(e.type==='cast-launched'){
      const skill=issued[e.actorId]?.skills.find(s=>s.id===e.skillId),begin=started.get(key);
      assert(skill&&begin!==undefined,'Launch without matching start');assert.equal(e.at-begin,skill.castMs,'Launched cast window mismatch');started.delete(key);
      if(skill.key==='basic'){const previous=lastBasic.get(e.actorId);if(previous!==undefined)assert(e.at-previous>=issued[e.actorId].traits.attackMs,'Basic cadence violated');lastBasic.set(e.actorId,e.at);}
    }
  }
}

export function auditCase(bout,catalog,limit=120000) {
  assert.equal(bout.verified,true);assert.equal(bout.error,'');assert.equal(bout.chunkReplayEqual,true);
  for(const actor of ['player','enemy'])issuedGuard(bout[`${actor}Issued`],bout.input[`${actor}Input`],actor,catalog);
  castWindows(bout.core.events,{player:bout.playerIssued,enemy:bout.enemyIssued});
  const diagnostic=diagnoseBout(bout),counts={},raw={player:0,enemy:0};
  for(const e of bout.core.events){
    counts[e.type]=(counts[e.type]??0)+1;
    if(e.type==='damage')raw[e.actorId]+=Number(e.detail);
  }
  assert(bout.core.now<=limit);const final=Object.fromEntries(bout.core.actors.map(x=>[x.id,x]));
  const outcome=final.player.health<=0?'player-dead':final.enemy.health<=0?'enemy-dead':'timeout';
  if(outcome==='timeout')assert.equal(bout.core.now,limit,'Unfinished live bout incorrectly counted as timeout');
  const p=diagnostic.actors.player,e=diagnostic.actors.enemy,issued=bout.playerIssued;
  return {input:bout.input,outcome,durationMs:bout.core.now,counts,diagnostic,
    enemyHash:hash(Buffer.from(JSON.stringify(bout.enemyIssued))),spent:issued.profile.ledger.spent,
    abilities:{hp:issued.profile.quantities.health,resourceMax:issued.resourceMax,attackMs:issued.traits.attackMs,physical:issued.profile.quantities.physical,magical:issued.profile.quantities.magical,
      ...Object.fromEntries(issued.skills.filter(x=>['break','frost','fire','recover'].includes(x.key)).flatMap(x=>[[`${x.key}CastMs`,x.castMs],[`${x.key}Cost`,x.cost]]))},
    metrics:{rawDamage:raw.player,effectiveDamage:p.effectiveDamageDealt,effectiveTaken:p.effectiveDamageTaken,paid:p.spent,restored:p.restored,resourceLeft:p.resource,resourceFraction:p.resource/p.cap,lowResourceMs:p.lowResourceMs,hpLeft:p.health,hpFraction:p.health/issued.profile.quantities.health,
      dodges:counts['attack-dodged']??0,parries:counts['attack-parried']??0,controls:counts['control-applied']??0,interrupts:counts.interrupted??0},
    nativeMetrics:{player:{health:p.health,resource:p.resource,damageDealt:raw.player,damageTaken:raw.enemy,resourceRestored:p.restored},enemy:{health:e.health,resource:e.resource,damageDealt:raw.enemy,damageTaken:raw.player,resourceRestored:e.restored}}};
}

export function pairRows(rows) {
  assert.equal(rows.length,360);assert.equal(new Set(rows.map(x=>x.input.caseId)).size,360,'Duplicate case');
  const groups=new Map();for(const row of rows){const i=row.input,key=JSON.stringify([i.playerInput.job,i.enemyInput.job,i.enemyStyle,i.seed,i.swappedSpawns]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);}
  assert.equal(groups.size,72);const pairs=[];
  const context=i=>{const c=structuredClone(i);delete c.caseId;delete c.preset;delete c.playerInput.stats;return c;};
  for(const [key,group] of groups){assert.equal(group.length,5);equal(group.map(x=>x.input.preset).sort(),['agi','baseline','custom-a','custom-b','dex']);const a=group.find(x=>x.input.preset==='baseline');
    for(const b of group.filter(x=>x!==a)){equal(context(a.input),context(b.input),'Unmatched non-stat context');assert.equal(a.spent,b.spent,'Unequal costs');assert.equal(a.enemyHash,b.enemyHash,'Enemy profile differs');
      const delta=Object.fromEntries(Object.keys(a.metrics).map(k=>[k,b.metrics[k]-a.metrics[k]]));
      const abilityDelta=Object.fromEntries(Object.keys(a.abilities).map(k=>[k,b.abilities[k]-a.abilities[k]]));
      pairs.push({context:JSON.parse(key),baseline:a.input.caseId,candidate:b.input.caseId,build:b.input.preset,before:{outcome:a.outcome,durationMs:a.durationMs,...a.metrics},after:{outcome:b.outcome,durationMs:b.durationMs,...b.metrics},delta,abilityDelta});
    }
  }
  assert.equal(pairs.length,288);return pairs;
}

export function aggregatePairs(pairs) {
  const groups=new Map();for(const p of pairs){const key=JSON.stringify([p.context[0],p.build,p.context[2]]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p);}
  return [...groups].map(([key,items])=>({job:JSON.parse(key)[0],build:JSON.parse(key)[1],enemyStyle:JSON.parse(key)[2],pairs:items.length,meanDelta:Object.fromEntries(Object.keys(items[0].delta).map(k=>[k,items.reduce((n,x)=>n+x.delta[k],0)/items.length]))}));
}

export function outcomeGroups(rows) {
  const groups=new Map();for(const row of rows){assert(['enemy-dead','player-dead','timeout'].includes(row.outcome),'Unknown outcome');const key=JSON.stringify([row.input.playerInput.job,row.input.preset,row.input.enemyStyle]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);}
  return [...groups].map(([key,items])=>({job:JSON.parse(key)[0],build:JSON.parse(key)[1],enemyStyle:JSON.parse(key)[2],bouts:items.length,
    outcomes:Object.fromEntries(['enemy-dead','player-dead','timeout'].map(k=>[k,items.filter(x=>x.outcome===k).length])),
    meanDurationMs:items.reduce((n,x)=>n+x.durationMs,0)/items.length}));
}
