import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
const [run,output]=process.argv.slice(2);
const json=p=>{const b=readFileSync(p);return JSON.parse(b.toString(b[0]===255&&b[1]===254?'utf16le':'utf8').replace(/^\uFEFF/,''));};
const j=n=>json(path.join(run,n));
const names=['str','agi','vit','int','dex','luk'];
const expected=[[19,19,2,2,17,2],[20,19,2,2,17,2],[1,2,17,21,20,1],[1,2,17,20,20,1]],spent=[132,135,137,134];
const result=[];
for(let i=0;i<4;i++){
 const base=`attack-${i}`,binding=j(base+'-binding.json'),core=j(base+'-core.json'),trace=j(base+'-trace.json'),preview=j(base+'-preview.json'),history=j(base+'-summary.json');
 const job=i<2?'swordsman':'magician';assert.deepEqual(names.map(k=>preview.profile.stats[k]),expected[i]);assert.equal(preview.profile.job,job);assert.deepEqual(preview.profile.ledger,{budget:139,spent:spent[i],remaining:139-spent[i]});
 assert.deepEqual(binding.issued,preview);const skill=preview.skills.find(s=>s.key===(i<2?'break':'frost'));assert.deepEqual(binding.skill,skill);
 const start=core.events[binding.startIndex],launch=core.events[binding.launchIndex],hit=core.events[binding.damageIndex];assert(binding.startIndex<binding.launchIndex&&binding.launchIndex<binding.damageIndex);
 assert.equal(start.type,'cast-started');assert.equal(launch.type,'cast-launched');assert.equal(hit.type,'damage');assert(Number(hit.detail)>0);
 for(const e of [start,launch,hit]){assert.equal(e.actorId,'player');assert.equal(e.targetId,'enemy');assert.equal(e.skillId,skill.id);}
 assert.equal(launch.at-start.at,skill.castMs);assert.equal(launch.at,hit.at);assert.equal(binding.resourceBefore-binding.resourceAfter,skill.cost);assert.equal(core.actors.find(a=>a.id==='player').resource,binding.resourceAfter);
 assert(trace.some(t=>t.kind==='command'&&t.actor==='player'&&t.key===skill.key&&t.result.ok));
 const round=history.rounds.at(-1);assert.equal(round.context.build,'custom');assert.deepEqual(round.issued,preview);assert.equal(round.metrics.paid,skill.cost);assert.equal(round.metrics.damage,Number(hit.detail));assert.equal(round.outcome,'stopped');
 if(i===1||i===3){assert(history.comparison.startsWith('Different setup'));const a=history.rounds[0].issued.profile,b=round.issued.profile;assert.equal(a.job,b.job);assert.equal(names.filter(k=>a.stats[k]!==b.stats[k]).length,1);}
 result.push({index:i,job,stats:expected[i],spent:spent[i],castMs:skill.castMs,cost:skill.cost,observedDamage:Number(hit.detail)});
}
const same=j('same-custom-summary.json');assert.equal(same.rounds.length,2);assert(same.comparison.startsWith('Same setup'));assert.deepEqual(same.rounds[0].issued,same.rounds[1].issued);
const full=j('budget-rejected-draft.json');assert.deepEqual(full.profile.stats,{str:3,agi:1,vit:1,int:40,dex:1,luk:1});assert.deepEqual(full.profile.ledger,{budget:139,spent:139,remaining:0});
assert.deepEqual(j('sword-editor-1280-draft.json'),j('sword-editor-1024-draft.json'));
writeFileSync(output,JSON.stringify({status:'PASS',checkedAt:new Date().toISOString(),attacks:result,sameCustomReplay:true,oneStatDifferences:true,fullBudgetRejectedUnchanged:true,limitations:['Engine input and HUD handler only','Fixed placement fixture; no HP/resource/CD writes','Not win-rate or causal balance proof']},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:'PASS',attacks:result}));
