import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {resolve,dirname,relative} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {gzipSync,gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';

// Local evidence processing only. No engine, network, secrets or gameplay mutation.
const [inputArg,outputArg,sourceManifestArg]=process.argv.slice(2);
assert(inputArg&&outputArg&&sourceManifestArg,'Usage: node tools/unreal/summarize-comparisons.mjs <Saved run> <new QA directory> <full-source-manifest.json>');
const input=resolve(inputArg),output=resolve(outputArg);
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const project=resolve(root,'unreal/Runehaven');
const sha=b=>createHash('sha256').update(b).digest('hex').toUpperCase();
const json=b=>JSON.parse(b.toString(b[0]===0xff&&b[1]===0xfe?'utf16le':'utf8').replace(/^\uFEFF/,''));
assert.deepEqual(json(Buffer.from('\uFEFF{"text":"測試"}','utf16le')),{text:'測試'});
const avoidance=counts=>({dodges:counts['attack-dodged']??0,parries:counts['attack-parried']??0});
assert.deepEqual(avoidance({'attack-dodged':2,'attack-parried':3}),{dodges:2,parries:3});
const headerBytes=await readFile(resolve(input,'header.json')),summaryBytes=await readFile(resolve(input,'summary.json'));
const header=json(headerBytes),summary=json(summaryBytes);
assert.equal(summary.headerSha256,sha(headerBytes));assert.equal(header.inventory.length,396);assert.equal(summary.cases.length,396);
assert.equal(summary.recorded,396);assert.equal(summary.expected,396);
const inventory=new Map(header.inventory.map(c=>[c.caseId,c]));assert.equal(inventory.size,396);
for(const source of header.sources){assert.equal(sha(await readFile(resolve(project,source.path))),source.sha256,`Source drift: ${source.path}`);}
// UE's recursive file query cleared the .cpp list on its second (.h) query.
// Keep that original header intact; independently bind the complete frozen source set.
const sourceManifest=resolve(sourceManifestArg),sourceCopy=sourceManifest.replace(/-manifest\.json$/,'');
assert.notEqual(sourceCopy,sourceManifest,'Manifest must name its adjacent frozen source directory');
const sourceBytes=await readFile(sourceManifest),fullSources=json(sourceBytes);
const sourcePaths=new Map(fullSources.map(s=>[s.path.replaceAll('\\','/'),s]));
const cpp=(await readdir(resolve(project,'Source/Runehaven'))).filter(n=>/\.(cpp|h)$/.test(n));
for(const name of cpp)assert(sourcePaths.has(`unreal/Runehaven/Source/Runehaven/${name}`),`Full manifest missing ${name}`);
for(const source of fullSources){assert.equal(sha(await readFile(resolve(root,source.path))),source.sha256,`Full source drift: ${source.path}`);assert.equal(sha(await readFile(resolve(sourceCopy,source.path))),source.sha256,`Frozen copy drift: ${source.path}`);}
const dll=fullSources.find(s=>s.path.replaceAll('\\','/').endsWith('/Binaries/Win64/UnrealEditor-Runehaven.dll'));
assert(dll);assert.equal(header.sources.find(s=>s.path.replaceAll('\\','/').endsWith('Binaries/Win64/UnrealEditor-Runehaven.dll')).sha256,dll.sha256);
const binding={fullManifestSha256:sha(sourceBytes),files:fullSources.length,compiledDllSha256:dll.sha256,originalHeaderSha256:sha(headerBytes),verifiedCurrentAndFrozen:true,note:'Original UE header sources is partial; full manifest supplies all C++ sources with the same compiled DLL. No bout rewritten.'};
const groups={baseline:72,mixed:36,'swapped-spawns':72,'extra-seed':216};
for(const [group,count] of Object.entries(groups))assert.equal(summary.cases.filter(c=>c.input.group===group).length,count);
await mkdir(output);await mkdir(resolve(output,'cases'));
await writeFile(resolve(output,'header.json'),headerBytes);await writeFile(resolve(output,'summary.json'),summaryBytes);
await writeFile(resolve(output,'full-source-manifest.json'),sourceBytes);await writeFile(resolve(output,'source-binding.json'),JSON.stringify(binding,null,2)+'\n');
const manifest=[],rows=[],seen=new Set();
for(const entry of summary.cases){
 const id=entry.input.caseId;assert(!seen.has(id));seen.add(id);assert.deepEqual(entry.input,inventory.get(id));
 const file=`cases/${id}.json`;assert.equal(entry.artifact,file);
 const bytes=await readFile(resolve(input,file));assert.equal(sha(bytes),entry.artifactSha256);
 const full=json(bytes);assert.deepEqual(full.input,entry.input);
 for(const actor of ['player','enemy'])assert.equal(full[`${actor}Issued`].profile.ledger.spent,135);
 const compressed=gzipSync(bytes,{level:9});assert.equal(sha(gunzipSync(compressed)),sha(bytes));
 await writeFile(resolve(output,`${file}.gz`),compressed);
 manifest.push({path:`${file}.gz`,sha256:sha(compressed),decodedSha256:sha(bytes),bytes:compressed.length});
 const fractions=Object.fromEntries(['player','enemy'].map(actor=>[actor,entry.metrics[actor].health/full[`${actor}Issued`].profile.quantities.health]));
 rows.push({...entry,hpFraction:fractions});
}
assert.equal((await readdir(resolve(input,'cases'))).filter(x=>x.endsWith('.json')).length,396);
const aggregate=list=>{
 const sum=fn=>list.reduce((s,x)=>s+fn(x),0),mean=fn=>sum(fn)/list.length;
 return {n:list.length,verified:sum(x=>+x.verified),replays:sum(x=>+x.chunkReplayEqual),playerDeaths:sum(x=>+(x.outcome==='player-dead')),enemyDeaths:sum(x=>+(x.outcome==='enemy-dead')),timeouts:sum(x=>+(x.outcome==='timeout')),meanDamageDealt:mean(x=>x.metrics.player.damageDealt),meanDamageTaken:mean(x=>x.metrics.player.damageTaken),meanHpFraction:mean(x=>x.hpFraction.player),meanResourceLeft:mean(x=>x.metrics.player.resource),meanResourceRestored:mean(x=>x.metrics.player.resourceRestored),dodges:sum(x=>avoidance(x.eventCounts).dodges),parries:sum(x=>avoidance(x.eventCounts).parries),criticals:sum(x=>x.eventCounts.critical??0),interrupts:sum(x=>x.eventCounts.interrupted??0),emptyInterrupts:sum(x=>x.eventCounts['interrupt-missed']??0),controls:sum(x=>x.eventCounts['control-applied']??0)};
};
const aggregates={all:aggregate(rows),groups:Object.fromEntries(Object.keys(groups).map(g=>[g,aggregate(rows.filter(x=>x.input.group===g))])),concentrated:[],mixed:[],styles:[]};
for(const player of header.comparison.jobs)for(const enemy of header.comparison.jobs){
 for(const preset of header.comparison.concentrated){const list=rows.filter(x=>['baseline','extra-seed'].includes(x.input.group)&&x.input.preset===preset.id&&x.input.playerInput.job===player&&x.input.enemyInput.job===enemy);aggregates.concentrated.push({player,enemy,preset:preset.id,...aggregate(list)});}
 for(const preset of header.comparison.mixed){const list=rows.filter(x=>x.input.group==='mixed'&&x.input.preset===preset.id&&x.input.playerInput.job===player&&x.input.enemyInput.job===enemy);aggregates.mixed.push({player,enemy,preset:preset.id,...aggregate(list)});}}
for(const style of header.comparison.styles)aggregates.styles.push({style,...aggregate(rows.filter(x=>x.input.enemyStyle===style))});
await writeFile(resolve(output,'aggregates.json'),JSON.stringify(aggregates,null,2)+'\n');
const f=n=>n.toFixed(1),job=s=>s==='swordsman'?'劍士':'法師';
const lines=['# 固定 396 局比較結果','','固定 Base20／Job10、雙方花費135點、無裝備卡片；玩家固定進攻型，對手三風格。這是版本化原創映射的自動對練，沒有驗證正式升級、打寶、保存或真人勝率。','','每局保留已核發profile、核心事件、公開觀測、已承諾決策、位置、資格、攻擊與RNG。137ms分段重跑只證明同實作確定性，不是獨立正確性oracle。比較幾何為comparison-pillar-v1，與UE森林導航分開。','','## 完整集合','','| 集合 | 局數 | 檢查通過 | 回放一致 | 玩家死亡 | 對手死亡 | 超時 |','|---|---:|---:|---:|---:|---:|---:|',...Object.entries(aggregates.groups).map(([g,x])=>`| ${g} | ${x.n} | ${x.verified} | ${x.replays} | ${x.playerDeaths} | ${x.enemyDeaths} | ${x.timeouts} |`),'','## 集中配點：固定四seed與三風格的全數結果','','下表每列12局。輸出／承傷為每局平均總傷害，生命為結束時比例；死亡／超時均納入，不挑勝局。','','| 玩家→對手 | 配點 | 輸出 | 承傷 | 生命% | 玩家／對手死亡 |','|---|---|---:|---:|---:|---:|',...aggregates.concentrated.map(x=>`| ${job(x.player)}→${job(x.enemy)} | ${x.preset.toUpperCase()} | ${f(x.meanDamageDealt)} | ${f(x.meanDamageTaken)} | ${f(x.meanHpFraction*100)} | ${x.playerDeaths}／${x.enemyDeaths} |`),'','## 混合配點','','每列3局，僅seed1的三風格，不與12局列當作相同取樣。','','| 玩家→對手 | 配點 | 輸出 | 承傷 | 生命% | 玩家／對手死亡 |','|---|---|---:|---:|---:|---:|',...aggregates.mixed.map(x=>`| ${job(x.player)}→${job(x.enemy)} | ${x.preset} | ${f(x.meanDamageDealt)} | ${f(x.meanDamageTaken)} | ${f(x.meanHpFraction*100)} | ${x.playerDeaths}／${x.enemyDeaths} |`),'','## 界線','','換位集合只交換出生位置，不交換player/enemy結算順序、策略或職業模板。各組非隨機抽樣，差異不能解讀為統計母體勝率。事件數包括雙方，聚合資料保留資源／恢復／迴避／招架／控制／打斷與空斷。正式成長、卡片疊加、玩家技巧與長期養成仍須另行實測。','','證據以header.json的完整inventory與source/binary SHA256定位；cases內gzip經解壓SHA256確認，manifest記壓縮前後hash。'];
await writeFile(resolve(output,'report.md'),lines.join('\n')+'\n');
for(const name of ['header.json','summary.json','aggregates.json','report.md','full-source-manifest.json','source-binding.json']){const bytes=await readFile(resolve(output,name));manifest.push({path:name,sha256:sha(bytes),bytes:bytes.length});}
await writeFile(resolve(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({output:relative(root,output),...aggregates.all,manifestSha256:sha(await readFile(resolve(output,'manifest.json')))},null,2));
