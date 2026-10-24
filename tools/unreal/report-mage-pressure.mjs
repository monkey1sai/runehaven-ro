import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,join,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {diagnoseBout} from './duel-diagnostics.mjs';
import {fileURLToPath} from 'node:url';

const sha=b=>createHash('sha256').update(b).digest('hex').toUpperCase();
const decode=b=>JSON.parse(b.toString(b[0]===0xff&&b[1]===0xfe?'utf16le':'utf8').replace(/^\uFEFF/,''));
const experiments={
 'RH-UE-MAGE-PRESSURE-COMPARE-v1':{policies:[1,2],qa:'unreal-mage-pressure-20261023'},
 'RH-UE-MAGE-PRESSURE-COMPARE-v2':{policies:[2,3],qa:'unreal-mage-cover-20261024',history:'unreal-mage-pressure-20261023'},
};
// Independent edge-intersection audit, using only the perceived public position.
export function coverOccludes(enemy,goal,tactics){
 const [cx,cy]=tactics.points.pillar[0],half=tactics.numbers.pillarHalfCm,h=half-tactics.numbers.coverInsetCm;
 if(!(h>0)||![...enemy,...goal].every(Number.isFinite)||enemy.every((v,i)=>v===goal[i]))return false;
 if([enemy,goal].some(p=>Math.abs(p[0]-cx)<=half&&Math.abs(p[1]-cy)<=half))return false;
 const d=goal.map((v,i)=>v-enemy[i]);
 for(let axis=0;axis<2;axis++)if(d[axis]!==0)for(const sign of [-1,1]){
  const center=[cx,cy],t=(center[axis]+sign*h-enemy[axis])/d[axis],other=1-axis;
  if(t>=0&&t<=1&&Math.abs(enemy[other]+t*d[other]-center[other])<=h)return true;
 }
 return false;
}
export function verifyInventory(headerBytes,summary){
 const header=decode(headerBytes);
 assert.equal(summary.headerSha256,sha(headerBytes),'Header binding');
 const exp=experiments[header.experimentVersion];assert(exp,'Supported fixed experiment');assert.equal(summary.recorded,144);assert.equal(summary.expected,144);
 assert.equal(summary.cases.length,144,'Exactly 144 case rows');assert.equal(header.inventory.length,144,'Exactly 144 inventory rows');
 assert.equal(header.tactics.version,`RH-UE-TACTICS-v${exp.policies[0]}`,'Baseline policy binding');
 assert.equal(header.pressureTactics.version,`RH-UE-TACTICS-v${exp.policies[1]}`,'Candidate policy binding');
 assert.equal(new Set(summary.cases.map(c=>c.input.caseId)).size,144);
 const expected=new Set();for(const policy of exp.policies)for(const seed of [1,7])for(const seat of [0,1])for(const style of ['aggressive','defensive','deceptive'])for(const stat of ['str','agi','vit','int','dex','luk'])expected.add(`v${policy}-seed${seed}-seat${seat}-${style}-${stat}`);
 assert.deepEqual(new Set(summary.cases.map(c=>c.input.caseId)),expected);
 assert.deepEqual(header.inventory,summary.cases.map(c=>c.input),'Header inventory binding');
 assert.equal(new Set(summary.cases.map(c=>c.artifact)).size,144,'Unique artifacts');
 const stats=['str','agi','vit','int','dex','luk'],styles=['aggressive','defensive','deceptive'];
 const profile=(job,focus)=>({job,stats:Object.fromEntries(stats.map(s=>[s,s===focus?40:1]))});
 for(const c of summary.cases){
  const m=/^v(\d)-seed(1|7)-seat(0|1)-(aggressive|defensive|deceptive)-(str|agi|vit|int|dex|luk)$/.exec(c.input.caseId);assert(m,'Canonical case ID');
  const [,policy,seed,seat,style,preset]=m,mage=profile('magician',preset),sword=profile('swordsman','str');
  assert.deepEqual(c.input,{caseId:m[0],group:'mage-pressure-v1',policy:+policy,seed:+seed,styleIndex:styles.indexOf(style),swordStyle:style,preset,mageActor:seat==='1'?'enemy':'player',swappedSpawns:false,playerInput:seat==='1'?sword:mage,enemyInput:seat==='1'?mage:sword},'Canonical fixed input');
 }
 return header;
}
export function verifyBout(c,bytes){
 assert(c.verified&&c.chunkReplayEqual&&c.error==='','Failed case');
 assert.equal(c.artifact,`cases/${c.input.caseId}.json`,'Canonical case artifact');
 assert.equal(sha(bytes),c.artifactSha256,'Artifact hash');
 const b=decode(bytes);assert(b.verified&&b.chunkReplayEqual&&b.error==='');
 assert.deepEqual(b.input,c.input,'Artifact input binding');return b;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
const [sourceArg,outputArg]=process.argv.slice(2);
assert(sourceArg&&outputArg,'Usage: node tools/unreal/report-mage-pressure.mjs <Saved run> <new QA directory>');
const source=resolve(sourceArg),out=resolve(outputArg),root=process.cwd();
assert(source.startsWith(resolve(root,'unreal/Runehaven/Saved/PressureComparisons')+sep),'Expected pressure run in this checkout');
assert(!existsSync(out),'Refuse overwriting evidence');
const json=p=>decode(readFileSync(p));
const summary=json(join(source,'summary.json')),header=verifyInventory(readFileSync(join(source,'header.json')),summary),experiment=experiments[header.experimentVersion];
assert(out.startsWith(resolve(root,'docs/qa',experiment.qa)+sep),'Expected this slice QA destination');
mkdirSync(join(out,'cases'),{recursive:true});const files=[],rows=[];let historical=0;
function save(name,bytes){writeFileSync(join(out,name),bytes,{flag:'wx'});files.push({path:name,bytes:bytes.length,sha256:sha(bytes)});}
for(const name of ['header.json','summary.json'])save(name,readFileSync(join(source,name)));
for(const c of summary.cases){
 assert.equal(c.artifact,`cases/${c.input.caseId}.json`,'Canonical case artifact');
 const bytes=readFileSync(join(source,c.artifact)),b=verifyBout(c,bytes);
 const d=diagnoseBout(b),id=c.input.mageActor,enemy=id==='player'?'enemy':'player',own=d.actors[id];
 if(experiment.history&&c.input.policy===experiment.policies[0]){
  const old=decode(gunzipSync(readFileSync(join(root,'docs/qa',experiment.history,'comparison-144/cases',c.input.caseId+'.json.gz'))));
  for(const key of ['core','rng','training','attack','eligibility','finalPositions'])assert.deepEqual(b[key],old[key],`${c.input.caseId}: historical ${key} drift`);historical++;
 }
 if(c.input.policy===1&&id==='player'){
  const name=`${c.input.seed===1?'baseline':'extra-seed'}-${c.input.preset}-magician-swordsman-${c.input.swordStyle}-${c.input.seed}.json.gz`;
  const old=decode(gunzipSync(readFileSync(join(root,'docs/qa/unreal-long-duel-20261023/comparison-396/cases',name))));
  for(const key of ['core','rng','training','attack','eligibility','finalPositions'])assert.deepEqual(b[key],old[key],`${c.input.caseId}: baseline ${key} drift`);historical++;
 }
 const windows=d.windows.filter(w=>w.actor===id);
 let coverPlans=0;
 if(c.input.policy>=3)for(const e of b.training.filter(e=>e.kind==='ai-plan'&&e.actor===id&&e.reason==='pressure-recovery-cover')){
  const o=b.training.find(v=>v.kind==='ai-observe'&&v.actor===id&&v.at===e.perceivedAt)?.observation;
  assert(o?.enemy&&o.policy===`RH-UE-TACTICS-v${c.input.policy}`,'Public perception and exact version required');
  assert(coverOccludes(o.enemy.position,e.destination,header.pressureTactics),`${c.input.caseId}: exposed cover planned at ${e.perceivedAt}`);coverPlans++;
 }
 rows.push({input:c.input,durationMs:d.durationMs,outcome:own.health===0?'mage-dead':d.actors[enemy].health===0?'mage-win':'timeout',aliveMs:own.aliveMs,lowResourceMs:own.lowResourceMs,effectiveDamage:own.effectiveDamageDealt,recoverStarted:own.recoverStarted,recoverCompleted:own.recoverCompleted,windows:windows.length,fullWindows:windows.filter(w=>w.observedMs===5000).length,fullEmptyWindows:windows.filter(w=>w.observedMs===5000&&w.effectiveDamage===0).length,windowDamage:windows.reduce((n,w)=>n+w.effectiveDamage,0),reasons:b.training.filter(e=>e.kind==='ai-execute'&&e.actor===id).reduce((m,e)=>(m[e.reason]=(m[e.reason]??0)+1,m),{})});
 const shifts=b.core.events.filter(e=>e.actorId===id&&e.type==='cast-launched'&&e.skillId===b[`${id}Issued`].skills.find(s=>s.key==='shift').id);
 Object.assign(rows.at(-1),{coverPlans,recoverInterrupted:own.recoverInterrupted,recoverCancelled:own.recoverCancelled,shifts:shifts.length,shiftCost:shifts.length*b[`${id}Issued`].skills.find(s=>s.key==='shift').cost});
 const compressed=gzipSync(bytes,{level:9});save(c.artifact+'.gz',compressed);files.at(-1).uncompressedSha256=sha(bytes);files.at(-1).uncompressedBytes=bytes.length;
}
assert.equal(historical,experiment.history?72:36);
const aggregate=filter=>{const r=rows.filter(filter);return {bouts:r.length,wins:r.filter(x=>x.outcome==='mage-win').length,losses:r.filter(x=>x.outcome==='mage-dead').length,timeouts:r.filter(x=>x.outcome==='timeout').length,averageSeconds:r.reduce((s,x)=>s+x.durationMs,0)/r.length/1000,lowResourceRatio:r.reduce((s,x)=>s+x.lowResourceMs,0)/r.reduce((s,x)=>s+x.aliveMs,0),fullWindows:r.reduce((s,x)=>s+x.fullWindows,0),fullEmptyWindows:r.reduce((s,x)=>s+x.fullEmptyWindows,0)};};
const totals=Object.fromEntries(experiment.policies.map(p=>[`v${p}`,aggregate(r=>r.input.policy===p)]));
for(const p of experiment.policies)for(const k of ['recoverStarted','recoverCompleted','recoverInterrupted','recoverCancelled','shifts','shiftCost','coverPlans'])totals[`v${p}`][k]=rows.filter(r=>r.input.policy===p).reduce((n,r)=>n+r[k],0);
const result={status:'PASS',replays:144,historicalExactMatches:historical,definitions:'Exact event-ledger alive milliseconds; paid main damage affordability; independent 5s control/interrupt windows. Fixed AI sample, not human balance.',totals,rows};
save('analysis.json',Buffer.from(JSON.stringify(result,null,2)+'\n'));
let report=`# 法師策略固定對照\n\n144/144完整重播一致；${historical}個舊版可比案例的core/RNG/動作/攻防/資格/位置完全一致。每版72局，六素質×三劍士風格×兩角色位置×兩seed，法師固定進攻AI。v3以上的掩體計畫以perceivedAt公開敵位獨立幾何稽核，共${rows.reduce((n,r)=>n+r.coverPlans,0)}筆；不保證未來敵位或實際停止點安全。\n\n|策略|法師勝|敗|超時|平均秒|資源不足時間比例|完整5秒空窗口／全部|\n|---|---:|---:|---:|---:|---:|---:|\n`;
for(const [name,t] of Object.entries(totals))report+=`|${name}|${t.wins}|${t.losses}|${t.timeouts}|${t.averageSeconds.toFixed(2)}|${(t.lowResourceRatio*100).toFixed(2)}%|${t.fullEmptyWindows}/${t.fullWindows}|\n`;
report+=`\n|流派|v${experiment.policies[0]} 勝／敗／超時|v${experiment.policies[1]} 勝／敗／超時|\n|---|---|---|\n`;
for(const stat of ['str','agi','vit','int','dex','luk']){const a=aggregate(r=>r.input.policy===experiment.policies[0]&&r.input.preset===stat),b=aggregate(r=>r.input.policy===experiment.policies[1]&&r.input.preset===stat);report+=`|${stat.toUpperCase()}|${a.wins}/${a.losses}/${a.timeouts}|${b.wins}/${b.losses}/${b.timeouts}|\n`;}
report+='\n資源不足不等於完全無法行動，auto與防禦仍可能合法。空窗口以完整5秒為分母；死亡截尾窗口另留原始分析，不混成失敗。這是固定AI策略與數值的診斷，沒有真人平衡、所有法師風格或正式升級公平性結論。\n';
save('report.md',Buffer.from(report));
writeFileSync(join(out,'manifest.json'),JSON.stringify({source,generatedAt:new Date().toISOString(),files},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:'PASS',replays:144,historicalExactMatches:historical,totals,out}));
}
