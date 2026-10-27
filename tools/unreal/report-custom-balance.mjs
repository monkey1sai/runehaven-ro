import {readFileSync,writeFileSync,readdirSync,mkdirSync} from 'node:fs';
import {resolve,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync,gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {hash,json,inventory,auditCase,pairRows,aggregatePairs,sourceInventory,attackBinding,outcomeGroups} from './custom-balance.mjs';

const [inputArg,outputArg]=process.argv.slice(2);assert(inputArg&&outputArg,'Usage: node tools/unreal/report-custom-balance.mjs <Saved custom run> <new QA directory>');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),project=resolve(root,'unreal/Runehaven'),input=resolve(inputArg),output=resolve(outputArg);
const hb=readFileSync(resolve(input,'header.json')),header=json(hb),summaryBytes=readFileSync(resolve(input,'summary.json')),summary=json(summaryBytes);
assert.equal(summary.headerSha256,hash(hb));assert.equal(header.tactics.version,'RH-UE-TACTICS-v1');
const config=json(readFileSync(resolve(project,'SourceData/custom-comparison-v1.json')));assert.deepEqual(header.comparison,config);
assert.deepEqual(header.catalog,json(readFileSync(resolve(project,'SourceData/catalog.json'))));assert.deepEqual(header.tactics,json(readFileSync(resolve(project,'SourceData/tactics-v1.json'))));
attackBinding(header.attack,json(readFileSync(resolve(project,'SourceData/attack-v2.json'))));
const expected=inventory(config),byId=new Map(expected.map(c=>[c.caseId,c]));
assert.deepEqual(header.inventory,expected);assert.equal(summary.recorded,360);assert.equal(summary.expected,360);assert.equal(summary.cases.length,360);
assert.equal(new Set(summary.cases.map(c=>c.input.caseId)).size,360);assert.equal(readdirSync(resolve(input,'cases')).filter(n=>n.endsWith('.json')).length,360);
const required=[];
function collect(dir){for(const e of readdirSync(resolve(project,dir),{withFileTypes:true})){assert(!e.isSymbolicLink(),'Linked source directory');const p=`${dir}/${e.name}`;if(e.isDirectory())collect(p);else if(/\.(cpp|h)$/.test(e.name))required.push(p);}}
collect('Source/Runehaven');required.push('Binaries/Win64/UnrealEditor-Runehaven.dll',...['catalog.json','attack-v2.json','tactics-v1.json','comparison-v1.json','comparison-long-v1.json','custom-comparison-v1.json'].map(n=>`SourceData/${n}`));
sourceInventory(header.sources,required);
for(const source of header.sources){const p=resolve(project,source.path);assert(p.startsWith(project+sep),'Source path outside project');assert.equal(hash(readFileSync(p)),source.sha256,`Source drift ${source.path}`);}
mkdirSync(output);mkdirSync(resolve(output,'cases'));const rows=[],manifest=[];
writeFileSync(resolve(output,'header.json'),hb,{flag:'wx'});writeFileSync(resolve(output,'summary.json'),summaryBytes,{flag:'wx'});
for(const entry of summary.cases){
  const id=entry.input.caseId;assert.deepEqual(entry.input,byId.get(id),'Inventory mismatch');assert.equal(entry.artifact,`cases/${id}.json`);
  const bytes=readFileSync(resolve(input,entry.artifact));assert.equal(hash(bytes),entry.artifactSha256);const bout=json(bytes);assert.deepEqual(bout.input,entry.input);
  const row=auditCase(bout,header.catalog);assert.equal(entry.verified,true);assert.equal(entry.error,'');assert.equal(entry.chunkReplayEqual,true);assert.equal(entry.durationMs,row.durationMs);assert.equal(entry.outcome,row.outcome);
  assert.deepEqual(entry.metrics,row.nativeMetrics,'Native summary differs from independent event reduction');assert.deepEqual(entry.eventCounts,row.counts,'Native event counts differ');rows.push(row);
  const compressed=gzipSync(bytes,{level:9});assert.equal(hash(gunzipSync(compressed)),hash(bytes));const path=`${entry.artifact}.gz`;writeFileSync(resolve(output,path),compressed,{flag:'wx'});manifest.push({path,sha256:hash(compressed),decodedSha256:hash(bytes),bytes:compressed.length});
}
const pairs=pairRows(rows),aggregates=aggregatePairs(pairs),outcomes=outcomeGroups(rows);
const coverage=Object.fromEntries(['control-applied','interrupted','interrupt-missed','attack-dodged','attack-parried'].map(k=>[k,rows.reduce((n,r)=>n+(r.counts[k]??0),0)]));
const report={status:'PASS',version:config.version,uniqueBouts:360,replayExecutions:360,contexts:72,pairedDifferences:288,headerSha256:hash(hb),guards:{issuedExactNonlinearCost135:true,resourceAndHpLedger:true,castAndBasicWindows:true,immutableGcdCooldownControlTemplates:true},coverage,limitations:['Matched-setting descriptive differences, not isolated causal stat effects or human PvP win rates','Same seed can map to different per-skill rolls as event order changes','Spawn swap does not swap player-first execution ordering','Classic policy only; no v4/equipment/growth/rewards/save','Avoidance/control counts include both actors; zero event count is not rule coverage'],aggregates,outcomes,pairs,rows};
writeFileSync(resolve(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});writeFileSync(resolve(output,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const f=n=>n.toFixed(2);const lines=['# 自訂六素質同成本受控比較','',`360 unique bouts，另360次同配置分段重播；72 contexts／288 paired differences。所有玩家與敵人實際spent135。`,'','下表是候選減相同context主屬基準的平均差；每列12對。傷害用扣除overkill的有效HP下降。paid是實付資源，正負都不直接代表強弱。','', '| 職業 | 配置 | 敵風格 | 有效傷害差 | 有效承傷差 | 實付資源差 | 剩餘HP比例差 |','| --- | --- | --- | ---: | ---: | ---: | ---: |',...aggregates.map(a=>`| ${a.job} | ${a.build} | ${a.enemyStyle} | ${f(a.meanDelta.effectiveDamage)} | ${f(a.meanDelta.effectiveTaken)} | ${f(a.meanDelta.paid)} | ${f(a.meanDelta.hpFraction)} |`),'','完整逐pair、核發能力差、終局與資源帳見report.json；原始case gzip可還原。', '', ...report.limitations.map(s=>`- ${s}`),'',`實際事件覆蓋：${JSON.stringify(coverage)}。零事件不能作規則PASS；以本片原生核心測試另驗。`,''];
lines.push('','各列同職業／流派／敵風格，兩敵職×3seed×2出生位置，共12局；列出全部結局，不是人類PvP勝率。','','| 職業 | 配置 | 敵風格 | 敵死亡 | 玩家死亡 | 超時 | 平均終止秒 |','| --- | --- | --- | ---: | ---: | ---: | ---: |',...outcomes.map(o=>`| ${o.job} | ${o.build} | ${o.enemyStyle} | ${o.outcomes['enemy-dead']} | ${o.outcomes['player-dead']} | ${o.outcomes.timeout} | ${f(o.meanDurationMs/1000)} |`),'');
writeFileSync(resolve(output,'README.md'),lines.join('\n'),{flag:'wx'});console.log(JSON.stringify({status:report.status,uniqueBouts:360,pairs:288,coverage,output}));
