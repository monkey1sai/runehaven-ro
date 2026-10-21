import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {createServer} from 'vite';

// Run from the writer root, passing an existing Playwright module. No installation or shared browser profile.
const playwrightPath=process.argv[2];
assert(playwrightPath&&path.isAbsolute(playwrightPath),'Pass the absolute path to an installed Playwright index.mjs');
const {chromium}=await import(pathToFileURL(playwrightPath).href);
const output='docs/qa/early-merge-20261021';
// Vite 6 treats port 0 as its default port; allow the next free loopback port without touching other servers.
const server=await createServer({server:{host:'127.0.0.1',port:5173,strictPort:false,watch:null}});
let browser;
try {
 await server.listen();
 const {StudyWorld}=await server.ssrLoadModule('/src/systems/archStudy/world.ts');
 const {freezeProfile}=await server.ssrLoadModule('/src/systems/archStudy/profile.ts');
 const profile=job=>freezeProfile({job,stats:job==='magician'?{str:1,agi:1,vit:10,int:20,dex:20,luk:1}:{str:20,agi:1,vit:20,int:1,dex:10,luk:1}});
 const make=()=>new StudyWorld({actors:[{id:'mage',profile:profile('magician'),team:1,position:[20000,19000]},{id:'sword',profile:profile('swordsman'),team:2,position:[22000,19000]}]});
 const cast=(w,actorId,skill,targetId)=>{
  const s=w.snapshot(),command={seq:s.sequence+1,atMs:s.core.now,type:'cast',actorId,skillId:actorId+'/'+skill,...(targetId?{targetId}:{})};
  assert.equal(w.submit(command).ok,true);return command;
 };
 const responseCases=[];
 for(const kind of ['open','interrupt','guard']) {
  const w=make(),commands=[cast(w,'mage','frost','sword')];
  const visibleThreat=w.perceive('sword').find(a=>a.id==='mage');
  assert.deepEqual(visibleThreat.cast,{endsAt:2000,interruptible:true});
  const prefix=w.snapshot(),prefixDamage=prefix.events.filter(e=>e.kind==='damage').reduce((sum,e)=>sum+Number(e.payload.detail),0);
  assert.equal(prefixDamage,0);assert.throws(()=>w.advanceTo(-1),/time/);
  if(kind!=='open')commands.push(cast(w,'sword',kind,kind==='interrupt'?'mage':undefined));
  w.advanceTo(2000);const snapshot=w.snapshot(),sword=snapshot.core.actors[1],mage=snapshot.core.actors[0];
  const oracle={open:{hp:2294,resource:1000},interrupt:{hp:2508,resource:900},guard:{hp:2401,resource:1000}}[kind];
  assert.equal(sword.health,oracle.hp);assert.equal(sword.resource,oracle.resource);
  if(kind==='interrupt'){assert.equal(sword.cooldowns['sword/interrupt'],10000);assert.deepEqual(mage.schoolLocks,{frost:4000});}
  if(kind==='guard'){assert.equal(sword.cooldowns['sword/guard'],30000);assert.deepEqual(mage.schoolLocks,{});}
  responseCases.push({kind,commands,visibleThreat,prefix,prefixDamage,earliestLegalResponse:kind==='open'?null:{atMs:0,afterThreatOrdinal:0,responseOrdinal:1,proof:'Integer simulation starts at0; threat accepted at seq1; response accepted at seq2 at0; negative time rejected. This is command legality, not human reaction latency.'},oracle,snapshot});
 }
 const replay=[];
 for(const hz of [null,30,60,144]) {
  const w=make(),commands=[cast(w,'mage','frost','sword'),cast(w,'sword','guard')];
  if(hz===null)w.advanceTo(10000);else{w.frame(0);for(let i=1;i<=hz*10;i++)w.frame(i*1000/hz);}
  const snapshot=w.snapshot();assert.equal(snapshot.core.now,10000);assert.equal(snapshot.events.length,snapshot.core.events.length);
  snapshot.events.forEach((event,ordinal)=>{assert.equal(event.ordinal,ordinal);assert(event.ruleRefs.length>0);assert.equal(event.kind,snapshot.core.events[ordinal].type);});
  if(replay.length)assert.deepEqual(snapshot,replay[0].snapshot);
  replay.push({hz,commands,acceptedElapsedMs:10000,snapshot,firstDivergence:null});
 }
 browser=await chromium.launch({channel:'chrome',headless:true});
 const context=await browser.newContext();
 const page=await context.newPage(),second=await context.newPage();
 const errors=[];for(const tab of [page,second])tab.on('pageerror',error=>errors.push(error.message));
 const address=server.httpServer.address(),origin=`http://127.0.0.1:${address.port}`;
 await Promise.all([page.goto(origin+'/tests/browser/saveStudy.html'),second.goto(origin+'/tests/browser/saveStudy.html')]);
 const name='rh:save-study/v1/browser-review-'+Date.now();
 const first=await page.evaluate(n=>window.study.acquire(n),name);
 const denied=await second.evaluate(n=>window.study.acquire(n),name);
 assert(first.writer&&first.locks&&first.indexedDB);assert.equal(denied.writer,false);
 await page.evaluate(()=>window.study.initialize());
 const recoveryBarrier=await page.evaluate(()=>window.study.recoveryBarrier());assert.equal(recoveryBarrier.rejected,true);
 const committed=await page.evaluate(()=>window.study.commit());
 assert.equal(committed.state.revision,2);assert.equal(committed.state.carry.hp,900);assert.equal(committed.state.assets.potions,0);assert.equal(committed.receipts.length,2);
 const aborted=await page.evaluate(()=>window.study.abortDeath());assert.equal(aborted.published.state.carry.hp,900);assert(!aborted.published.events.includes('Death'));
 const reopened=await page.evaluate(()=>window.study.reopen());assert.deepEqual(reopened,committed);
 const replayed=await page.evaluate(()=>window.study.replay());assert.equal(replayed.kind,'replayed');
 const dead=await page.evaluate(()=>window.study.death());assert.equal(dead.restored.revision,3);assert.equal(dead.restored.carry.dead,true);
 await page.evaluate(()=>window.study.release());
 const handed=await second.evaluate(n=>window.study.acquire(n),name);assert.equal(handed.writer,true);
 const stale=await page.evaluate(()=>window.study.staleWrite());assert.equal(stale.code,'LEASE');
 const secondRead=await second.evaluate(()=>window.study.readonly());assert.deepEqual(secondRead.state,dead.restored);
 await second.evaluate(()=>window.study.release());
 const missing=await second.evaluate(()=>window.study.missingLocks());assert.equal(missing.writer,false);assert.deepEqual(errors,[]);
 const platform={browser:browser.version(),headless:true,origin,name,first,denied,recoveryBarrier,committed,aborted,reopened,replayed,dead,handed,stale,secondRead,missing,pageErrors:errors,visualAcceptance:'NOT_RUN'};
 await page.evaluate(r=>window.study.show(r),platform);
 await page.screenshot({path:output+'/platform-summary.png',fullPage:true});
 const sources=['src/config/archStudy.ts','src/systems/archStudy/profile.ts','src/systems/archStudy/events.ts','src/systems/archStudy/world.ts','src/systems/archStudy/companion.ts','src/systems/archStudy/space.ts','src/systems/pvp/index.ts','src/ui/pvp-clock.ts','src/systems/saveStudy/coordinator.ts','src/systems/saveStudy/repository.ts','src/systems/saveStudy/indexedDb.ts','src/systems/saveStudy/lease.ts','tests/browser/saveStudy.ts','tools/azerothcore/source-lock.json','tools/azerothcore/effective-source-lock.json','tools/rathena/source-lock.json',output+'/verify-runtime.mjs'];
 const sourceHashes=sources.map(p=>({path:p,sha256:crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')}));
 const evidence={schema:'rh-early-review-runtime/1',timestamp:new Date().toISOString(),status:'PASS_BOUNDED_A0_S0_RUNTIME',originalCandidate:'cf374d97f0a39ac084fe315c2b4e705c33344156',policy:'source-core-cancel-owned-gcd/original-study-quantity',sourceHashes,responseCases,replay,platform,limitations:['A0 earliest response is simulation command legality, not measured human reaction time.','ruleRefs identify this adopted implementation and original study config; no official-server parity claim.','Real headless Chrome storage/locking test; not visible gameplay, audio or FPS acceptance.','C0, full F1, product approval D01-D06, formal save schema and migration are outside this result.']};
 fs.writeFileSync(output+'/runtime.json',JSON.stringify(evidence,null,2)+'\n');
 console.log(JSON.stringify({status:evidence.status,responseCases:responseCases.length,replay:replay.map(x=>x.hz),firstDivergence:null,browser:platform.browser,recoveryBarrier:'PASS',twoPages:'PASS',pageErrors:errors.length}));
} finally {
 await browser?.close();await server.close();
}
