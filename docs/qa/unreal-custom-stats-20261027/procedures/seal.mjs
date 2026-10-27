import {readFileSync,writeFileSync,readdirSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const qa='docs/qa/unreal-custom-stats-20261027';
const json=p=>{const b=readFileSync(p);return JSON.parse(b.toString(b[0]===255&&b[1]===254?'utf16le':'utf8').replace(/^\uFEFF/,''));};
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex').toUpperCase();
const dllSha256='CBAE728AF9FCB938E0E81886BA4DD28A38B842A15585CF5DDF9BC30A78A1A883';
assert.equal(hash('unreal/Runehaven/Binaries/Win64/UnrealEditor-Runehaven.dll'),dllSha256);
const runs=[];
for(const [name,count] of [['regression01',38],['regression02',42],['background01',1],['background02',1],['background03',1],['background04',1]]){
 const report=json(`${qa}/${name}/index.json`),launch=json(`${qa}/${name}-launch.json`),exit=json(`${qa}/${name}-exit.json`);
 assert.equal(report.succeeded,count,name);for(const k of ['failed','notRun','inProcess','succeededWithWarnings'])assert.equal(report[k],0,`${name}.${k}`);
 assert.equal(launch.dllSha256,name==='regression01'?'D7E057A865B9422EE4BCE42BE505FEA86FB7DE970BF9CEE5DB845658328AFC15':dllSha256);assert.equal(exit.code,0);assert.equal(exit.pid,launch.pid);
 for(const t of report.tests)assert.equal(t.state,'Success',t.fullTestPath);
 const log=readFileSync(`${qa}/${name}.txt`,'utf8');assert(!/Error:|Fatal error|Ensure condition|Assertion failed/.test(log),name);
 assert(log.includes('custom-stats-delivery-20261027/ddc: Writable'),`${name} actual cache`);
 assert.equal(launch.foregroundActivationRequested,false);
 if(name.startsWith('background')){assert(launch.arguments.includes('-RenderOffScreen'));assert(!launch.arguments.includes('-nullrhi'));assert.equal(report.devices[0].renderMode,'D3D11_SM5');assert(!/Set new viewmode: Wireframe/.test(log));}
 runs.push({name,succeeded:report.succeeded,tests:report.tests.map(t=>t.fullTestPath),dllSha256:launch.dllSha256,launchSha256:hash(`${qa}/${name}-launch.json`),mode:launch.acceptanceMode});
}
assert.equal(json(`${qa}/background01-audit.json`).status,'PASS');assert.equal(json(`${qa}/background04-audit.json`).status,'PASS');
const selection=json(`${qa}/background02/selection-audit.json`);assert.equal(selection.selections.length,18);
const names=['str','agi','vit','int','dex','luk'],expected=[[40,1,1,1,1,1],[1,40,1,1,1,1],[1,1,40,1,1,1],[1,1,1,40,1,1],[1,1,1,1,40,1],[1,1,1,1,1,40],[20,20,1,1,18,1],[1,1,18,20,20,1],[1,20,20,1,1,18]],seen=new Set();
for(const s of selection.selections){assert.deepEqual(names.map(k=>s.profile.stats[k]),expected[s.selectionIndex]);assert.deepEqual(s.profile.ledger,{budget:139,spent:135,remaining:4});const key=`${s.profile.job}/${s.selectionIndex}`;assert(!seen.has(key));seen.add(key);}
for(const job of ['magician','swordsman'])for(let i=0;i<9;i++)assert(seen.has(`${job}/${i}`));
const exercises=[];
for(const name of ['interrupt','escape','cover']){const s=json(`${qa}/background03/exercise-${name}-result-summary.json`);assert.equal(s.outcome,'pass');assert(s.finishedAt>0&&s.finishedAt<=45000);exercises.push({name,finishedAt:s.finishedAt});}
assert.equal(json(`${qa}/background03/exercise-incomplete-summary.json`).outcome,'incomplete');
const sources=[];
for(const dir of ['unreal/Runehaven/Source','unreal/Runehaven/SourceData','unreal/Runehaven/Config','unreal/Runehaven/Content'])for(const p of readdirSync(dir,{recursive:true}).filter(p=>/\.(cpp|h|cs|json|ini|uasset|umap)$/.test(p))){const path=`${dir}/${p}`.replaceAll('\\','/');sources.push({path,sha256:hash(path)});}
for(const path of ['.gitattributes','unreal/Runehaven/Runehaven.uproject','docs/gdd/27_custom_stat_allocation.md','docs/current_task.md'])sources.push({path,sha256:hash(path)});
const artifacts=readdirSync(qa,{recursive:true}).filter(p=>p!=='delivery-binding.json'&&statSync(`${qa}/${p}`).isFile()).map(p=>({path:p.replaceAll('\\','/'),sha256:hash(`${qa}/${p}`)}));
const result={status:'PASS',checkedAt:new Date().toISOString(),base:'a9d7a910ba18d75c1324be157fa4c09e1bf7f571',dllSha256,runs,custom:json(`${qa}/background01-audit.json`),selectionCount:seen.size,exercises,sources,artifacts,limitations:['Node MCP direct native process; Unreal-specific MCP bridge not claimed connected','Background RenderOffScreen GPU; regular OS window, natural OS input, audible speaker output and FPS NOT_RUN','Four custom attacks are not balance or win-rate proof','Formal rewards/save/XP/equipment excluded','Remote CI, full restore, merge and cleanup are separate final gates in external receipts']};
writeFileSync(`${qa}/delivery-binding.json`,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:result.status,sources:sources.length,artifacts:artifacts.length,runs:runs.map(r=>[r.name,r.succeeded])}));
