import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,readdirSync,mkdirSync} from 'node:fs';
import {resolve,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync,gunzipSync} from 'node:zlib';
import {hash,json,sourceInventory,outcomeGroups} from './custom-balance.mjs';
import {mageInventory,analyzeMage,magePairs} from './mage-timing.mjs';

const [inputArg,outputArg]=process.argv.slice(2);assert(inputArg&&outputArg,'Usage: report-mage-timing.mjs <Saved mage run> <new QA directory>');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),project=resolve(root,'unreal/Runehaven'),input=resolve(inputArg),output=resolve(outputArg);
assert(input.startsWith(resolve(project,'Saved/MageTiming')+sep));
assert(output.startsWith(resolve(root,'docs/qa/unreal-mage-timing-20261027')+sep));
const hb=readFileSync(resolve(input,'header.json')),sb=readFileSync(resolve(input,'summary.json')),header=json(hb),summary=json(sb);
assert.equal(header.experimentVersion,'RH-UE-MAGE-TIMING-v1');assert.equal(header.expectedBouts,108);assert.equal(summary.headerSha256,hash(hb));
for(const [key,file] of [['comparison','custom-comparison-v1.json'],['catalog','catalog.json'],['attack','attack-v2.json'],['tactics','tactics-v1.json']])assert.deepEqual(header[key],json(readFileSync(resolve(project,'SourceData',file))));
const expected=mageInventory(header.comparison);assert.deepEqual(header.inventory,expected);assert.equal(summary.expected,108);assert.equal(summary.recorded,108);assert.deepEqual(summary.cases.map(c=>c.input),expected);
assert.equal(readdirSync(resolve(input,'cases')).filter(n=>n.endsWith('.json')).length,108);
const required=[];function collect(dir){for(const e of readdirSync(resolve(project,dir),{withFileTypes:true})){assert(!e.isSymbolicLink());const p=`${dir}/${e.name}`;if(e.isDirectory())collect(p);else if(/\.(cpp|h)$/.test(e.name))required.push(p);}}
collect('Source/Runehaven');required.push('Binaries/Win64/UnrealEditor-Runehaven.dll',...['catalog.json','attack-v2.json','tactics-v1.json','comparison-v1.json','comparison-long-v1.json','custom-comparison-v1.json'].map(n=>`SourceData/${n}`));
sourceInventory(header.sources,required);for(const s of header.sources){const p=resolve(project,s.path);assert(p.startsWith(project+sep));assert.equal(hash(readFileSync(p)),s.sha256,`Source drift ${s.path}`);}
const history=resolve(root,'docs/qa/unreal-custom-balance-20261027/matrix'),historical=json(readFileSync(resolve(history,'summary.json')));
mkdirSync(output);mkdirSync(resolve(output,'cases'));const rows=[],files=[];
const save=(name,bytes)=>{writeFileSync(resolve(output,name),bytes,{flag:'wx'});files.push({path:name,bytes:bytes.length,sha256:hash(bytes)});};
save('header.json',hb);save('summary.json',sb);
for(const c of summary.cases){
  assert.equal(c.artifact,`cases/${c.input.caseId}.json`);const bytes=readFileSync(resolve(input,c.artifact));assert.equal(hash(bytes),c.artifactSha256);
  const b=json(bytes);assert.deepEqual(b.input,c.input);const prior=historical.cases.find(x=>x.input.caseId===c.input.caseId);assert(prior,'Missing historical counterpart');
  const oldBytes=gunzipSync(readFileSync(resolve(history,prior.artifact+'.gz')));assert.equal(hash(oldBytes),prior.artifactSha256);const old=json(oldBytes);
  for(const key of ['input','playerIssued','enemyIssued','core','rng','training','attack','eligibility','finalPositions'])assert.deepEqual(b[key],old[key],`History changed: ${c.input.caseId}/${key}`);
  const row=analyzeMage(b,header.catalog);assert.equal(c.verified,true);assert.equal(c.error,'');assert.equal(c.chunkReplayEqual,true);assert.equal(c.outcome,row.outcome);assert.equal(c.durationMs,row.durationMs);assert.deepEqual(c.metrics,row.nativeMetrics);assert.deepEqual(c.eventCounts,row.counts);rows.push(row);
  const zipped=gzipSync(bytes,{level:9});assert.equal(hash(gunzipSync(zipped)),hash(bytes));save(c.artifact+'.gz',zipped);
}
const pairs=magePairs(rows,expected),outcomes=outcomeGroups(rows),groups=[];
for(const build of ['baseline','custom-a','custom-b'])for(const enemy of ['swordsman','magician'])for(const style of ['aggressive','defensive','deceptive']){
  const rs=rows.filter(r=>r.input.preset===build&&r.input.enemyInput.job===enemy&&r.input.enemyStyle===style);assert.equal(rs.length,6);
  groups.push({build,enemy,style,bouts:rs.length,outcomes:Object.fromEntries(['enemy-dead','player-dead','timeout'].map(k=>[k,rs.filter(r=>r.outcome===k).length])),mean:Object.fromEntries(Object.keys(rs[0].metrics).map(k=>[k,rs.reduce((n,r)=>n+r.metrics[k],0)/rs.length]))});
}
const windows=rows.flatMap(r=>r.windows),classifications={};for(const w of windows)classifications[w.classification]=(classifications[w.classification]??0)+1;
const report={status:'PASS',version:header.experimentVersion,uniqueBouts:108,replays:108,historicalExactMatches:108,contexts:36,pairs:72,
  windowDefinition:'5s after successful player control/interrupt, bounded by terminal/death. Overlapping windows are not additive benefit or guaranteed kills.',
  windows:windows.length,fullWindows:windows.filter(w=>w.observedMs===5000).length,truncatedWindows:windows.filter(w=>w.observedMs<5000).length,classifications,
  limitations:['Classic fixed Base20/Job10 only; not human PvP or global balance','Point legality and nominal fit do not establish continuous opportunity or a strategy fault','Same seed may consume rolls in different order; spawn swap retains player-first scheduling','No formula/AI changes, rewards or saving; no foreground, natural OS input, audible audio or FPS claim'],groups,outcomes,pairedDifferences:pairs,rows};
save('report.json',Buffer.from(JSON.stringify(report,null,2)+'\n'));
const f=n=>n.toFixed(2);save('README.md',Buffer.from(['# 法師混合配點時機與資源診斷','',`108 unique bouts＋108重播，108歷史九欄完全相同；36contexts／72同成本配對。${report.windows}反制後傷害窗（完整${report.fullWindows}、截尾${report.truncatedWindows}）。`,'',
  '反制窗是5秒觀察區間，只有實際目標死亡才算窗內擊殺；重疊窗的傷害／時間不可加總。低資源時間是存活且不足最低付費傷害技能cost的時間。回復cap裁切只計已完成回復，取消／中斷另列。','',
  '| 配點 | 敵職 | 風格 | 敵死/玩家死/超時 | 平均實付 | 平均實回 | 低資源秒 | 回復完成/中斷/取消 | 成功/空打斷 |','| --- | --- | --- | --- | ---: | ---: | ---: | --- | --- |',
  ...groups.map(g=>`| ${g.build} | ${g.enemy} | ${g.style} | ${g.outcomes['enemy-dead']}/${g.outcomes['player-dead']}/${g.outcomes.timeout} | ${f(g.mean.paid)} | ${f(g.mean.restored)} | ${f(g.mean.lowResourceMs/1000)} | ${f(g.mean.recoverCompleted)}/${f(g.mean.recoverInterrupted)}/${f(g.mean.recoverCancelled)} | ${f(g.mean.interruptSuccess)}/${f(g.mean.interruptMissed)} |`),'','每列6局；表中事件數為每局平均。詳report.json逐局窗口／回復／打斷索引與配對差。','',...report.limitations.map(s=>`- ${s}`),''].join('\n')));
save('manifest.json',Buffer.from(JSON.stringify({version:report.version,files:[...files]},null,2)+'\n'));console.log(JSON.stringify({status:'PASS',uniqueBouts:108,windows:report.windows,classifications,output}));
