import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,join,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {diagnoseBout} from './duel-diagnostics.mjs';
import {fileURLToPath} from 'node:url';

const sha=b=>createHash('sha256').update(b).digest('hex').toUpperCase();
const decode=b=>JSON.parse(b.toString(b[0]===0xff&&b[1]===0xfe?'utf16le':'utf8').replace(/^\uFEFF/,''));
export function verifyInventory(headerBytes,summary){
 const header=decode(headerBytes);
 assert.equal(summary.headerSha256,sha(headerBytes),'Header binding');
 assert.equal(header.experimentVersion,'RH-UE-MAGE-PRESSURE-COMPARE-v1');assert.equal(summary.recorded,144);assert.equal(summary.expected,144);
 assert.equal(new Set(summary.cases.map(c=>c.input.caseId)).size,144);
 const expected=new Set();for(const policy of [1,2])for(const seed of [1,7])for(const seat of [0,1])for(const style of ['aggressive','defensive','deceptive'])for(const stat of ['str','agi','vit','int','dex','luk'])expected.add(`v${policy}-seed${seed}-seat${seat}-${style}-${stat}`);
 assert.deepEqual(new Set(summary.cases.map(c=>c.input.caseId)),expected);
 assert.deepEqual(header.inventory,summary.cases.map(c=>c.input),'Header inventory binding');
 assert.equal(new Set(summary.cases.map(c=>c.artifact)).size,144,'Unique artifacts');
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
assert(out.startsWith(resolve(root,'docs/qa/unreal-mage-pressure-20261023')+sep),'Expected this slice QA destination');
assert(!existsSync(out),'Refuse overwriting evidence');
const json=p=>decode(readFileSync(p));
const summary=json(join(source,'summary.json'));verifyInventory(readFileSync(join(source,'header.json')),summary);
mkdirSync(join(out,'cases'),{recursive:true});const files=[],rows=[];let historical=0;
function save(name,bytes){writeFileSync(join(out,name),bytes,{flag:'wx'});files.push({path:name,bytes:bytes.length,sha256:sha(bytes)});}
for(const name of ['header.json','summary.json'])save(name,readFileSync(join(source,name)));
for(const c of summary.cases){
 assert.equal(c.artifact,`cases/${c.input.caseId}.json`,'Canonical case artifact');
 const bytes=readFileSync(join(source,c.artifact)),b=verifyBout(c,bytes);
 const d=diagnoseBout(b),id=c.input.mageActor,enemy=id==='player'?'enemy':'player',own=d.actors[id];
 if(c.input.policy===1&&id==='player'){
  const name=`${c.input.seed===1?'baseline':'extra-seed'}-${c.input.preset}-magician-swordsman-${c.input.swordStyle}-${c.input.seed}.json.gz`;
  const old=decode(gunzipSync(readFileSync(join(root,'docs/qa/unreal-long-duel-20261023/comparison-396/cases',name))));
  for(const key of ['core','rng','training','attack','eligibility','finalPositions'])assert.deepEqual(b[key],old[key],`${c.input.caseId}: baseline ${key} drift`);historical++;
 }
 const windows=d.windows.filter(w=>w.actor===id);
 rows.push({input:c.input,durationMs:d.durationMs,outcome:own.health===0?'mage-dead':d.actors[enemy].health===0?'mage-win':'timeout',aliveMs:own.aliveMs,lowResourceMs:own.lowResourceMs,effectiveDamage:own.effectiveDamageDealt,recoverStarted:own.recoverStarted,recoverCompleted:own.recoverCompleted,windows:windows.length,fullWindows:windows.filter(w=>w.observedMs===5000).length,fullEmptyWindows:windows.filter(w=>w.observedMs===5000&&w.effectiveDamage===0).length,windowDamage:windows.reduce((n,w)=>n+w.effectiveDamage,0),reasons:b.training.filter(e=>e.kind==='ai-execute'&&e.actor===id).reduce((m,e)=>(m[e.reason]=(m[e.reason]??0)+1,m),{})});
 const compressed=gzipSync(bytes,{level:9});save(c.artifact+'.gz',compressed);files.at(-1).uncompressedSha256=sha(bytes);files.at(-1).uncompressedBytes=bytes.length;
}
assert.equal(historical,36);
const aggregate=filter=>{const r=rows.filter(filter);return {bouts:r.length,wins:r.filter(x=>x.outcome==='mage-win').length,losses:r.filter(x=>x.outcome==='mage-dead').length,timeouts:r.filter(x=>x.outcome==='timeout').length,averageSeconds:r.reduce((s,x)=>s+x.durationMs,0)/r.length/1000,lowResourceRatio:r.reduce((s,x)=>s+x.lowResourceMs,0)/r.reduce((s,x)=>s+x.aliveMs,0),fullWindows:r.reduce((s,x)=>s+x.fullWindows,0),fullEmptyWindows:r.reduce((s,x)=>s+x.fullEmptyWindows,0)};};
const totals={v1:aggregate(r=>r.input.policy===1),v2:aggregate(r=>r.input.policy===2)};
const result={status:'PASS',replays:144,historicalExactMatches:historical,definitions:'Exact event-ledger alive milliseconds; paid main damage affordability; independent 5s control/interrupt windows. Fixed AI sample, not human balance.',totals,rows};
save('analysis.json',Buffer.from(JSON.stringify(result,null,2)+'\n'));
let report='# 法師壓力策略固定對照\n\n144/144完整重播一致；36個v1可比舊案例的core/RNG/動作/攻防/資格/位置完全一致。每版72局，六素質×三劍士風格×兩角色位置×兩seed，法師固定進攻AI。\n\n|策略|法師勝|敗|超時|平均秒|資源不足時間比例|完整5秒空窗口／全部|\n|---|---:|---:|---:|---:|---:|---:|\n';
for(const [name,t] of Object.entries(totals))report+=`|${name}|${t.wins}|${t.losses}|${t.timeouts}|${t.averageSeconds.toFixed(2)}|${(t.lowResourceRatio*100).toFixed(2)}%|${t.fullEmptyWindows}/${t.fullWindows}|\n`;
report+='\n|流派|v1 勝／敗／超時|v2 勝／敗／超時|\n|---|---|---|\n';
for(const stat of ['str','agi','vit','int','dex','luk']){const a=aggregate(r=>r.input.policy===1&&r.input.preset===stat),b=aggregate(r=>r.input.policy===2&&r.input.preset===stat);report+=`|${stat.toUpperCase()}|${a.wins}/${a.losses}/${a.timeouts}|${b.wins}/${b.losses}/${b.timeouts}|\n`;}
report+='\n資源不足不等於完全無法行動，auto與防禦仍可能合法。空窗口以完整5秒為分母；死亡截尾窗口另留原始分析，不混成失敗。這是固定AI策略與數值的診斷，沒有真人平衡、所有法師風格或正式升級公平性結論。\n';
save('report.md',Buffer.from(report));
writeFileSync(join(out,'manifest.json'),JSON.stringify({source,generatedAt:new Date().toISOString(),files},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:'PASS',replays:144,historicalExactMatches:historical,totals,out}));
}
