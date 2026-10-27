import {readFileSync,writeFileSync,readdirSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const qa='docs/qa/unreal-post-duel-feedback-20261026';
const json=p=>{const b=readFileSync(p);return JSON.parse(b.toString(b[0]===255&&b[1]===254?'utf16le':'utf8').replace(/^\uFEFF/,''));};
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex').toUpperCase();
const dllSha256='E177E9A2FE7D4055539EB9A3A82D33335CCC93EB076989F9FD07A6040989B30A';
assert.equal(hash('unreal/Runehaven/Binaries/Win64/UnrealEditor-Runehaven.dll'),dllSha256);
const runs=[];
for(const [name,count] of [['regression03',38],['background01',1],['background02',1],['background03',1]]){
 const report=json(`${qa}/${name}/index.json`),launch=json(`${qa}/${name}-launch.json`),exit=json(`${qa}/${name}-exit.json`);
 assert.equal(report.succeeded,count,name);for(const k of ['failed','notRun','inProcess','succeededWithWarnings'])assert.equal(report[k],0,`${name}.${k}`);
 assert.equal(launch.dllSha256,dllSha256);assert.equal(exit.code,0);assert.equal(exit.pid,launch.pid);
 for(const t of report.tests)assert.equal(t.state,'Success',t.fullTestPath);
 const log=readFileSync(`${qa}/${name}.txt`,'utf8');assert(!/Error:|Fatal error|Ensure condition|Assertion failed/.test(log),name);
 assert(log.includes('post-duel-feedback-delivery-20261026/ddc: Writable'),`${name} actual cache`);
 if(name.startsWith('background')){assert(launch.arguments.includes('-RenderOffScreen'));assert(!launch.arguments.includes('-nullrhi'));assert.equal(report.devices[0].renderMode,'D3D11_SM5');assert(!/Set new viewmode: Wireframe/.test(log));}
 runs.push({name,succeeded:report.succeeded,tests:report.tests.map(t=>t.fullTestPath),launchSha256:hash(`${qa}/${name}-launch.json`),mode:launch.acceptanceMode});
}
assert.equal(json(`${qa}/background01-raw-audit.json`).status,'PASS');
const expected=[[40,1,1,1,1,1],[1,40,1,1,1,1],[1,1,40,1,1,1],[1,1,1,40,1,1],[1,1,1,1,40,1],[1,1,1,1,1,40],[20,20,1,1,18,1],[1,1,18,20,20,1],[1,20,20,1,1,18]],names=['str','agi','vit','int','dex','luk'];
const audit=json(`${qa}/background02/selection-audit.json`),selections=new Set();assert.equal(audit.selections.length,18);
for(const s of audit.selections){const id=s.selectionIndex;assert(id>=0&&id<9);assert.deepEqual(names.map(k=>s.profile.stats[k]),expected[id]);assert.deepEqual(s.profile.ledger,{budget:139,spent:135,remaining:4});const key=`${s.profile.job}/${id}`;assert(!selections.has(key));selections.add(key);}
for(const job of ['swordsman','magician'])for(let i=0;i<9;i++)assert(selections.has(`${job}/${i}`));
const attacks=[];
for(let i=0;i<4;i++){
 const base=`${qa}/background02/attack-${i}`,b=json(base+'-binding.json'),c=json(base+'-core.json'),p=json(base+'-preview.json'),trace=json(base+'-trace.json');
 assert.deepEqual(b.issued,p);assert.deepEqual(names.map(k=>p.profile.stats[k]),expected[[0,6,3,7][i]]);assert.equal(p.profile.job,i<2?'swordsman':'magician');
 const skill=p.skills.find(s=>s.key===(i<2?'break':'frost'));assert.deepEqual(b.skill,skill);
 const start=c.events[b.startIndex],launch=c.events[b.launchIndex],hit=c.events[b.damageIndex];assert(b.startIndex<b.launchIndex&&b.launchIndex<b.damageIndex);
 assert.equal(start.type,'cast-started');assert.equal(launch.type,'cast-launched');assert.equal(hit.type,'damage');assert(Number(hit.detail)>0);
 for(const e of [start,launch,hit]){assert.equal(e.actorId,'player');assert.equal(e.targetId,'enemy');assert.equal(e.skillId,skill.id);}
 assert.equal(launch.at-start.at,skill.castMs);assert.equal(hit.at,launch.at);assert.equal(b.resourceBefore-b.resourceAfter,skill.cost);assert.equal(c.actors.find(a=>a.id==='player').resource,b.resourceAfter);
 assert(trace.some(t=>t.kind==='command'&&t.actor==='player'&&t.key===skill.key&&t.result.ok));
 attacks.push({index:i,job:p.profile.job,build:[0,6,3,7][i],key:skill.key,actualDamage:Number(hit.detail),castMs:skill.castMs,cost:skill.cost});
}
const exercises=[];
for(const name of ['interrupt','escape','cover']){const s=json(`${qa}/background03/exercise-${name}-result-summary.json`);assert.equal(s.outcome,'pass');assert(s.finishedAt>0&&s.finishedAt<=45000);exercises.push({name,finishedAt:s.finishedAt,recent:s.recent});}
assert.equal(json(`${qa}/background03/exercise-incomplete-summary.json`).outcome,'incomplete');
const sources=[];
for(const dir of ['unreal/Runehaven/Source','unreal/Runehaven/SourceData','unreal/Runehaven/Config'])for(const p of readdirSync(dir,{recursive:true}).filter(p=>/\.(cpp|h|cs|json|ini)$/.test(p))){const path=`${dir}/${p}`.replaceAll('\\','/');sources.push({path,sha256:hash(path)});}
for(const path of ['.gitattributes','unreal/Runehaven/Runehaven.uproject','docs/gdd/26_post_duel_feedback_plan.md','docs/current_task.md'])sources.push({path,sha256:hash(path)});
const artifacts=readdirSync(qa,{recursive:true}).filter(p=>p!=='delivery-binding.json'&&statSync(`${qa}/${p}`).isFile()).map(p=>({path:p.replaceAll('\\','/'),sha256:hash(`${qa}/${p}`)}));
const result={status:'PASS',checkedAt:new Date().toISOString(),base:'ea3951de6cfe93ae4f2244b3b8a5015b9c2ebf66',dllSha256,runs,selectionCount:selections.size,attacks,exercises,sources,artifacts,limitations:['Node MCP launches native UE; Unreal MCP runtime bridge connection NOT_VERIFIED','RenderOffScreen GPU acceptance; regular OS background window and natural OS keyboard/mouse NOT_RUN','Audible speaker output and FPS NOT_RUN','Prior visible01 numeric ledger PASS but wireframe defect; final background01 proves F1 correction','Formal growth/rewards/drops/save excluded','Exact-head remote CI, restore and merge are separate delivery gates']};
writeFileSync(`${qa}/delivery-binding.json`,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:result.status,sources:sources.length,artifacts:artifacts.length,runs:runs.map(r=>[r.name,r.succeeded]),selectionCount:selections.size,attacks,exercises}));
