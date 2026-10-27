import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,join,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {diagnoseBout} from './duel-diagnostics.mjs';
import {verifyInventory,verifyBout,auditEscape} from './report-mage-pressure.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex').toUpperCase();
const decode=b=>JSON.parse(b.toString(b[0]===255&&b[1]===254?'utf16le':'utf8').replace(/^\uFEFF/,''));
const mains=['frost','fire'];
export function auditSamples(b,{classicResourceRatio=false}={}){
 const id=b.input.mageActor, skills=new Map(b[`${id}Issued`].skills.map(s=>[s.id,s]));
 const samples=b.diagnostics;assert(Array.isArray(samples)&&samples.length,'Missing independent diagnostic samples');
 let lastCore=0,lastTraining=0,lastAt=0,resource=b[`${id}Issued`].resourceMax;
 let traceCursor=0,pending=null;const observed=new Set(),commands=new Set(),boundaries=new Map();
 for(const [sequence,s] of samples.entries()){
  assert.equal(s.sequence,sequence,'Sample sequence');assert.equal(s.actor,id,'Mage sample owner');
  assert(Number.isSafeInteger(s.at)&&s.at>=lastAt&&s.at<=b.core.now,'Sample clock');lastAt=s.at;
  assert(Number.isSafeInteger(s.coreCount)&&s.coreCount>=lastCore&&s.coreCount<=b.core.events.length,'Core count cursor');
  assert(Number.isSafeInteger(s.trainingCount)&&s.trainingCount>=lastTraining&&s.trainingCount<=b.training.length,'Training count cursor');lastTraining=s.trainingCount;
  for(let i=lastCore;i<s.coreCount;i++){
   const e=b.core.events[i];assert(e.at<=s.at,'Future core event in sample');
   if(e.actorId!==id)continue;
   if(e.type==='cast-launched')resource-=skills.get(e.skillId).cost;
   if(e.type==='resource-restored')resource+=Number(e.detail);
  }lastCore=s.coreCount;assert.equal(s.resource,resource,'Post-debit ledger binding');
  while(traceCursor<s.trainingCount){const e=b.training[traceCursor++];assert(e.at<=s.at,'Future training event');if(e.actor!==id)continue;
   if(e.kind==='ai-plan')pending={reason:e.reason,type:e.type,key:e.key,perceivedAt:e.perceivedAt,due:e.due};
   if(e.kind==='ai-execute'||e.kind==='ai-reject')pending=null;
  }
  assert.deepEqual(s.pending,pending,'Original pending/deadline binding');
  const last=b.training[s.trainingCount-1];
  if(s.phase==='pre-decision'){
   assert(last?.kind==='ai-observe'&&last.actor===id&&last.at===s.at,'Pre-decision original trace binding');
   assert(!observed.has(s.trainingCount-1),'Duplicate original observation');observed.add(s.trainingCount-1);
   const o=last.observation;
   for(const k of ['healthRatio','controlled','position','direction'])assert.deepEqual(s[k],o[k],`Original ${k}`);
   if(classicResourceRatio){assert.equal(o.policy,undefined,'Classic observation only');assert.equal(o.resource,undefined,'Classic trace omits absolute resource');assert.equal(s.resource/b[`${id}Issued`].resourceMax,o.resourceRatio,'Original Classic resource ratio');}
   else assert.deepEqual(s.resource,o.resource,'Original resource');
   assert.equal(s.enemyVisible,!!o.enemy,'Public enemy binding');
   assert.deepEqual(Object.keys(s.skills).sort(),Object.keys(o.skills).sort(),'All own skills captured');
   for(const [k,v] of Object.entries(s.skills))assert.equal(v.ownReady,o.skills[k].ready,'Original own-ready binding');
  }else if(s.phase==='post-command'){
   assert(last?.kind==='command'&&last.actor===id&&last.at===s.at&&last.key!=='basic','Post-command original trace binding');
   assert(!commands.has(s.trainingCount-1),'Duplicate post-command sample');commands.add(s.trainingCount-1);
  }else{
   assert.equal(s.phase,'post-ai-boundary','Known diagnostic phase');assert(s.at>0&&s.at%100===0,'AI boundary clock');
   assert(!boundaries.has(s.at),'Duplicate AI boundary');boundaries.set(s.at,s);
   assert(!b.training.slice(s.trainingCount).some(e=>e.at===s.at),'Boundary must follow both actors at this clock');
  }
  for(const [k,v] of Object.entries(s.skills)){
   const issued=[...skills.values()].find(x=>x.key===k);assert(issued,'Issued skill only');
   assert.equal(v.castMs,issued.castMs);assert.equal(v.cost,issued.cost);
   assert.equal(v.ownReady,v.ownFirstReason==='','Own readiness query agreement');
   if(issued.target==='enemy'&&!s.enemyVisible)assert.equal(v.admissionFirstReason,null,'Hidden admission must be UNKNOWN');
   else assert.equal(typeof v.admissionFirstReason,'string','Visible first reason required');
   if(v.admissionFirstReason==='')assert.equal(v.ownFirstReason,'','Full admission requires own legality');
  }
 }
 assert.equal(observed.size,b.training.filter(e=>e.kind==='ai-observe'&&e.actor===id).length,'Every original mage observation captured');
 assert.deepEqual(commands,new Set(b.training.flatMap((e,i)=>e.kind==='command'&&e.actor===id&&e.key!=='basic'?[i]:[])),'Every non-basic command has exactly one post sample');
 for(let at=100;at<b.core.now;at+=100)assert(boundaries.has(at),'Missing completed AI boundary');
 const terminal=b.core.events.some(e=>e.type==='death'&&e.at===b.core.now)||b.core.now===120000;
 if(b.core.now>0&&b.core.now%100===0&&!terminal)assert(boundaries.has(b.core.now),'Missing non-terminal final boundary');
 if(terminal)assert(!boundaries.has(b.core.now),'Terminal boundary must not be fabricated');
 return samples;
}

export function classifyWindow(w,samples){
 // These are observations, not an exhaustive proof of every time between samples.
 const points=samples.filter(s=>s.phase==='pre-decision'&&s.coreCount>w.index&&s.at>=w.at&&s.at<=w.end);
 const first=(predicate)=>{for(const s of points)for(const key of mains)if(predicate(s,s.skills[key]))return {sequence:s.sequence,at:s.at,key};return null;};
 const own=first((s,k)=>k.ownReady),legal=first((s,k)=>k.admissionFirstReason==='');
 const nominal=first((s,k)=>k.admissionFirstReason===''&&s.at+k.castMs<=w.end);
 const constraints={};const decisions={};
 for(const s of points){
  for(const key of mains){const k=s.skills[key];for(const [query,reason] of [['own',k.ownFirstReason],['admission',k.admissionFirstReason]])if(reason!=='' ){
   const tag=`${query}:${reason??'UNKNOWN'}`;constraints[tag]=(constraints[tag]??0)+1;
  }}
  if(s.pending)decisions[s.pending.reason]=(decisions[s.pending.reason]??0)+1;
 }
 let classification=w.effectiveDamage>0?'observed-damage':w.observedMs<5000?'truncated-no-damage':!points.length?'UNKNOWN':
  points.every(s=>mains.every(k=>s.resource<s.skills[k].cost))?'resource-insufficient-at-all-observations':
  !legal?'no-observed-full-admission':'point-legal-continuity-unproven';
 return {...w,classification,firstSample:points[0]?.sequence??null,lastSample:points.at(-1)?.sequence??null,
  firstOwnReady:own,firstFullAdmission:legal,firstNominalFit:nominal,firstReasonCounts:constraints,pendingReasonSamples:decisions,
  candidateMiss:'UNPROVEN',limitation:'Point observations and nominal cast duration do not prove future geometry, uninterrupted cast or alternative outcome.'};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [sourceArg,outArg]=process.argv.slice(2);assert(sourceArg&&outArg,'Usage: report-counter-windows.mjs <Saved/CounterDiagnostics run> <new QA directory>');
 const root=process.cwd(),source=resolve(sourceArg),out=resolve(outArg);
 assert(source.startsWith(resolve(root,'unreal/Runehaven/Saved/CounterDiagnostics')+sep));
 assert(out.startsWith(resolve(root,'docs/qa/unreal-counter-window-20261025')+sep));assert(!existsSync(out),'Refuse overwriting evidence');
 const read=p=>decode(readFileSync(p)),history=resolve(root,'docs/qa/unreal-mage-escape-20261024/comparison-144');
 const historical=read(join(history,'summary.json')),oldHeader=verifyInventory(readFileSync(join(history,'header.json')),historical);
 const summary=read(join(source,'summary.json')),headerBytes=readFileSync(join(source,'header.json')),header=decode(headerBytes);
 assert.equal(header.experimentVersion,'RH-UE-COUNTER-DIAG-v1');assert.equal(summary.headerSha256,sha(headerBytes));assert.equal(summary.expected,72);assert.equal(summary.recorded,72);assert.equal(header.expectedBouts,72);
 const oldRows=historical.cases.filter(c=>c.input.policy===4);
 assert.equal(summary.cases.length,72);assert.deepEqual(header.inventory,oldRows.map(c=>c.input),'Fixed 72 historical inputs');assert.deepEqual(summary.cases.map(c=>c.input),header.inventory);
 for(const k of ['catalog','attack','comparison'])assert.deepEqual(header[k],oldHeader[k],`Historical ${k} unchanged`);
 assert.deepEqual(header.tactics,oldHeader.pressureTactics,'v4 unchanged');
 mkdirSync(join(out,'cases'),{recursive:true});const files=[],rows=[];
 const save=(name,bytes)=>{writeFileSync(join(out,name),bytes,{flag:'wx'});files.push({path:name,bytes:bytes.length,sha256:sha(bytes)});};
 for(const name of ['header.json','summary.json'])save(name,readFileSync(join(source,name)));
 for(const c of summary.cases){
  const bytes=readFileSync(join(source,c.artifact)),b=verifyBout(c,bytes),old=oldRows.find(r=>r.input.caseId===c.input.caseId);
  assert(old,'Historical case');const prior=verifyBout(old,gunzipSync(readFileSync(join(history,old.artifact+'.gz'))));
  for(const k of ['input','playerIssued','enemyIssued','core','rng','training','attack','eligibility','finalPositions'])assert.deepEqual(b[k],prior[k],`${c.input.caseId} historical ${k}`);
  const samples=auditSamples(b),id=c.input.mageActor,d=diagnoseBout(b);auditEscape(b,id,header.tactics);
  const windows=d.windows.filter(w=>w.actor===id).map(w=>classifyWindow(w,samples));
  const shift=b[`${id}Issued`].skills.find(s=>s.key==='shift');
  const shifts=b.core.events.flatMap((e,index)=>e.actorId===id&&e.type==='cast-launched'&&e.skillId===shift.id?[{index,at:e.at,type:'shift',actor:id,target:id==='player'?'enemy':'player'}]:[]).map(w=>{
   const death=b.core.events.find((e,i)=>i>w.index&&e.type==='death');const end=Math.min(b.core.now,w.at+5000,death?.at??b.core.now);
   const hits=b.core.events.flatMap((e,index)=>index>w.index&&e.at<=end&&e.type==='damage'&&e.actorId===id?[{index,at:e.at,raw:Number(e.detail)}]:[]);
   const commands=b.training.flatMap((e,index)=>e.kind==='command'&&e.actor===id&&e.at===w.at&&e.key==='shift'&&e.type==='cast'&&e.result.ok?[{index,...e}]:[]);
   assert.equal(commands.length,1,'Successful shift exact command');const command=commands[0];
   const post=samples.filter(s=>s.phase==='post-command'&&s.trainingCount===command.index+1);assert.equal(post.length,1,'Shift requires exact post-command sample');assert(post[0].coreCount>w.index&&post[0].at===w.at);
   return {index:w.index,at:w.at,end,observedMs:end-w.at,firstDamageDelayMs:hits.length?hits[0].at-w.at:null,damageEventIndices:hits.map(h=>h.index),commandIndex:command.index,result:command.result,postSample:post[0].sequence};
  });
  const commands=b.training.flatMap((e,index)=>e.kind==='command'&&e.actor===id&&e.key!=='basic'?[{index,...e}]:[]);
  const casts=b.core.events.flatMap((e,index)=>e.actorId===id&&e.type.startsWith('cast-')?[{index,...e}]:[]);
  rows.push({caseId:c.input.caseId,input:c.input,durationMs:b.core.now,windows,shifts,commands,casts,sampleCount:samples.length});
  save(c.artifact+'.gz',gzipSync(bytes,{level:9}));
 }
 const windows=rows.flatMap(r=>r.windows),shifts=rows.flatMap(r=>r.shifts),classifications={};for(const w of windows)classifications[w.classification]=(classifications[w.classification]??0)+1;
 assert.equal(windows.length,219);assert.equal(windows.filter(w=>w.observedMs===5000).length,198);assert.equal(shifts.length,82);
 const report={status:'PASS',version:'RH-UE-COUNTER-DIAG-v1',historicalExactMatches:72,probedReplayExactMatches:72,
  windows:windows.length,fullWindows:198,truncatedWindows:21,successfulShifts:shifts.length,classifications,
  noAggregateWindowDamage:'Overlapping windows are descriptive only; never sum their damage/time as total benefit.',
  interpretation:'First query reasons and 100ms decision observations only. No candidate strategy fault established by point legality alone. Classic/v4 unchanged.',rows};
 save('analysis.json',Buffer.from(JSON.stringify(report,null,2)+'\n'));
 save('manifest.json',Buffer.from(JSON.stringify({version:report.version,files},null,2)+'\n'));
 console.log(JSON.stringify({status:report.status,historicalExactMatches:72,windows:219,fullWindows:198,truncatedWindows:21,shifts:82,classifications}));
}
