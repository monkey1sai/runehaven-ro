// Documentation/arithmetic validation only. No product build, gameplay or independent review.
import assert from 'node:assert/strict';
import {readFile,writeFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {dirname,resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {dropReport,progressReport} from './design-checks.mjs';
const root=dirname(fileURLToPath(import.meta.url));
const checks=[];
const check=(name,fn)=>{fn();checks.push({name,status:'PASS'});};
const hash=b=>createHash('sha256').update(b).digest('hex');
const configBytes=await readFile(join(root,'candidate-config.json'));
const cfg=JSON.parse(configBytes);
check('candidate-not-release',()=>{assert.equal(cfg.status,'PROPOSED_NOT_APPROVED');assert.equal(cfg.releaseEnabled,false);assert.equal(cfg.selectedProductProfile,null);});
const spec=await readFile(join(root,'SPEC.md'),'utf8');
const acceptance=await readFile(join(root,'ACCEPTANCE.md'),'utf8');
const idPattern=/\b(?:FR-[A-Z]+-\d{3}|NFR-\d{3})\b/g;
const requirements=spec.match(idPattern)??[];
const coverage=new Set(acceptance.match(idPattern)??[]);
check('unique-requirement-ids',()=>assert.equal(requirements.length,new Set(requirements).size));
check('all-requirements-covered',()=>{assert(requirements.length>50);assert.deepEqual(requirements.filter(id=>!coverage.has(id)),[]);assert.deepEqual([...coverage].filter(id=>!requirements.includes(id)),[]);});
const designReport={schema:'rh-design-arithmetic/2',specVersion:cfg.specVersion,scope:'Author reference calculations, NOT product/runtime/100000-player simulation',targetDrops:dropReport(cfg),longTailProgress:progressReport(cfg),assumptions:{iidGeometricModel:true,killsPerHourIncludeDeathDowntime:true,inventoryCapacityIgnoredForIncomeModel:true,regularPowerGrowthFinite:true}};
await writeFile(join(root,'design-report.json'),JSON.stringify(designReport,null,2)+'\n');
const docs=['README.md','SPEC.md','CONTRACTS.md','ACCEPTANCE.md','ROADMAP.md','SOURCES.md','CHANGES.md','F1-ACCEPTANCE.md','ECONOMY-TAIL.md','M0-INVENTORY.md','REVIEW-STATUS.md','P2-FIX.md'];
const linkChecks=[];
for(const file of docs){
 const text=await readFile(join(root,file),'utf8');
 for(const [,url] of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)){
  if(/^(https?:|mailto:|#)/.test(url))continue;
  const target=url.split('#')[0];
  // validation.json is emitted at the end of this run.
  if(target==='validation.json')continue;
  await access(resolve(root,target));linkChecks.push({file,target});
 }
}
checks.push({name:'relative-markdown-links',status:'PASS',links:linkChecks.length});
const map=(p,x)=>p.base+Math.floor(p.addedMax*x/(x+p.k));
for(const [name,p]of Object.entries(cfg.quantityMapping)){
 if(typeof p!=='object')continue;
 check('mapping-domain-max-'+name,()=>{assert.equal(map(p,p.sourceMax),p.expectedMax);assert(Number.isSafeInteger(p.addedMax*p.sourceMax));});
}
const cost=n=>Math.floor((n-1)/10)+2;
const budget=level=>48+Array.from({length:level-1},(_,i)=>Math.floor((i+2)/5)+3).reduce((a,b)=>a+b,0);
const spent=stats=>stats.reduce((sum,n)=>sum+Array.from({length:n-1},(_,i)=>cost(i+1)).reduce((a,b)=>a+b,0),0);
const examples=[];
for(const ex of cfg.examples){
 const result={hp:map(cfg.quantityMapping.health,ex.roHp),mana:map(cfg.quantityMapping.mana,ex.roSp),physicalUnit:map(cfg.quantityMapping.physical,ex.physicalPower),magicalUnit:map(cfg.quantityMapping.magical,ex.magicalPower)};
 result.magicBurst=Math.round(result.magicalUnit*1.5);
 result.magicBurstGuard=Math.round(result.magicalUnit*1.5*.5);
 check('example-'+ex.id,()=>{assert.deepEqual(result,ex.expected);assert.equal(spent(ex.baseStats),ex.expectedStatSpent);assert.equal(budget(ex.baseLevel),ex.expectedBudget);assert(ex.expectedStatSpent<=ex.expectedBudget);});
 examples.push({id:ex.id,spent:spent(ex.baseStats),budget:budget(ex.baseLevel),...result});
}
check('terminal-round-once',()=>{const n=299n*15000n*5000n,d=10000n*10000n;assert.equal(Number((2n*n+d)/(2n*d)),224);assert.equal(Math.round(Math.round(299*1.5)*.5),225);});
check('skill-summary-namespace-and-count',()=>{assert.equal(cfg.skills.length,12);assert.equal(new Set(cfg.skills.map(s=>s.id)).size,12);assert(cfg.skills.every(s=>s.id.startsWith('rh:')));});
let state=1;const vector=[];
for(let i=0;i<5;i++){state^=state<<13;state^=state>>>17;state^=state<<5;state>>>=0;vector.push(state);}
check('rng-golden-vectors',()=>assert.deepEqual(vector,cfg.rng.seed1Golden));
const dropDistributions=cfg.economy.independentRolls.map(r=>{
 const p=r.numerator/r.denominator;
 assert(p>0&&p<1);
 const quantile=q=>Math.ceil(Math.log1p(-q)/Math.log1p(-p));
 return {...r,p,P50:quantile(.5),P90:quantile(.9),P99:quantile(.99),noDropAfter40hAt90PerHour:Math.exp(3600*Math.log1p(-p)),medianHoursAt90KillsPerHour:quantile(.5)/90};
});
check('rare-drop-median-example',()=>{assert.equal(dropDistributions.find(r=>r.category==='card').P50,347);assert.equal(dropDistributions.find(r=>r.category==='namedRare').P50,3466);});
check('regular-30-minute-income-example',()=>assert.equal(90*.5*(cfg.economy.normalCurrency.min+cfg.economy.normalCurrency.max)/2,360));
check('safety-and-approval-boundaries',()=>{assert.equal(cfg.q1Research.rewardsEnabled,false);assert.equal(cfg.q1Research.inputGateMs,0);assert.equal(cfg.economy.pityEnabled,false);assert.equal(cfg.economy.luckAffectsLoot,false);assert.equal(cfg.f1ProductCandidate.sourceImmunityCardsEnabled,false);});
check('world-encounter-continuity-candidate',()=>{assert.equal(cfg.f1ProductCandidate.worldSession.encounterEndResetsCore,false);assert.equal(cfg.f1ProductCandidate.worldSession.maxPoolIncreaseHeals,false);assert.equal(cfg.f1ProductCandidate.worldSession.cooldownsDrLocksCarryAcrossEncounters,true);});
check('f1-haste-math-domain-not-profile-reachability',()=>{
 const p=cfg.f1ProductCandidate;
 for(const stat of [1,99,100,200,1000]){
  const agi=Math.floor(p.agiHaste.maxAddedBp*stat/(stat+p.agiHaste.k));
  const dex=Math.floor(p.dexHaste.maxAddedBp*stat/(stat+p.dexHaste.k));
  assert(agi>=0&&agi<1000);assert(dex>=0&&dex<1500);
  assert(Math.max(p.autoAttackMinMs,Math.floor(p.autoAttackBaseMs*10000/(10000+agi)))>=1000);
  assert(Math.max(p.eligibleCastFloorMs,Math.floor(2000*10000/(10000+dex)))>=800);
 }
 assert.equal(cfg.simulation.gcdMs,1500);
});
check('candidate-xp-monotonic-and-safe',()=>{
 const p=cfg.progression.baseXp;let previous=0;
 for(let level=1;level<99;level++){const value=p.constant+p.linear*level+p.quadratic*level*level;assert(Number.isSafeInteger(value));assert(value>previous);previous=value;}
});
check('skill-unlock-point-budget',()=>{
 for(const job of ['swordsman','magician']){
  const paid=job==='swordsman'?[2,3,5,8]:[2,3,4,5,8];
  for(let level=1;level<=50;level++)assert(paid.filter(l=>l<=level).length<=level-1);
 }
});
let sourceReadback={status:'NOT_RUN',reason:'No --source-root supplied; portable documentation checks do not assume a user-local worktree.'};
const arg=process.argv.indexOf('--source-root');
if(arg>=0){
 const sourceRoot=resolve(process.argv[arg+1]);
 const manifestPath=join(sourceRoot,'docs/qa/wotlk-dbc-product-manifest.json');
 const bytes=await readFile(manifestPath);const manifest=JSON.parse(bytes);
 assert.equal(hash(bytes),'e09c7c567fb4b33044a52a4b4c036352ba16c7f6026b6429e756507a361f98da');
 const failures=[];
 for(const entry of manifest.files){const b=await readFile(join(sourceRoot,entry.path));if(b.length!==entry.bytes||hash(b)!==entry.sha256)failures.push(entry.path);}
 const gdd=await readFile(join(sourceRoot,'docs/gdd/05_ro_stats_pvp_mapping_design.md'));
 assert.equal(hash(gdd),'81e07c838e198f84d8fa989aaf09f4c740f70784555abd5d35563a47112d0b71');
 assert.deepEqual(failures,[]);
 sourceReadback={status:'PASS',sourceRoot,manifestSha256:hash(bytes),verifiedProductFiles:manifest.files.length,q1DesignSha256:hash(gdd),claim:'Read-only bytes/hash check, not rerun of product tests or original-game REA'};
}
const regression=spawnSync(process.execPath,['--test',join(root,'validate-spec-checks.mjs')],{encoding:'utf8'});
assert.equal(regression.status,0,regression.stdout+regression.stderr);
checks.push({name:'revision-design-regressions',status:'PASS',scope:'Node design reference tests, not product tests',output:regression.stdout});
const fileDigests={};
for(const name of [...docs,'candidate-config.json','validate-spec.mjs','design-checks.mjs','validate-spec-checks.mjs','design-report.json','m0-evidence.json','delivery-evidence.json']){const b=await readFile(join(root,name));fileDigests[name]={bytes:b.length,sha256:hash(b)};}
const result={schema:'rh-spec-document-validation/1',at:new Date().toISOString(),specVersion:cfg.specVersion,status:'PASS',checks,requirementCount:requirements.length,acceptanceScenarioCount:new Set([...acceptance.matchAll(/^\| (AT-\d+) \|/gm)].map(m=>m[1])).size,configSha256:hash(configBytes),examples,dropDistributions,sourceReadback,fileDigests,independentReview:'PENDING_FOR_THIS_CANDIDATE',authorFixStatus:cfg.revision.authorFixStatus,historicalReviewEvidence:'reviews/ receipts apply only to their exact historical inputs, not this candidate',historicalBaselines:['delivery-evidence.json','m0-evidence.json'],ownerApproval:'PENDING',productImplementation:'NOT_RUN',productTestsBuild:'F1_NOT_RUN_M0_BASELINES_SEPARATE',originalGameArtifactREA:'NOT_RUN',gameRuntimeFPSAudio:'NOT_RUN'};
await writeFile(join(root,'validation.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({status:result.status,checks:checks.length,requirements:requirements.length,configSha256:result.configSha256,sourceReadback,dropDistributions,productTestsBuild:result.productTestsBuild,independentReview:result.independentReview},null,2));
