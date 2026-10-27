import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyWindow,auditSamples} from './report-counter-windows.mjs';

const window={index:4,at:1000,end:6000,observedMs:5000,effectiveDamage:0};
const skill=(reason,own=reason)=>({ownReady:own==='',ownFirstReason:own,admissionFirstReason:reason,castMs:1500,cost:150});
const point=(changes={})=>({sequence:0,phase:'pre-decision',coreCount:5,at:1100,resource:79,skills:{frost:skill('resource'),fire:skill('moving','resource')},pending:{reason:'pressure-kite'},...changes});
test('post-debit resource restriction retains simultaneous first query reasons',()=>{
 const r=classifyWindow(window,[point()]);assert.equal(r.classification,'resource-insufficient-at-all-observations');
 assert.equal(r.firstReasonCounts['own:resource'],2);assert.equal(r.firstReasonCounts['admission:moving'],1);assert.equal(r.firstFullAdmission,null);
});
test('point admission never promotes a candidate or continuous casting proof',()=>{
 const r=classifyWindow(window,[point({resource:200,skills:{frost:skill(''),fire:skill('school-lock')}})]);
 assert.equal(r.classification,'point-legal-continuity-unproven');assert.equal(r.firstNominalFit.key,'frost');assert.equal(r.candidateMiss,'UNPROVEN');
});
test('pre-event same-ms observations and post-command state cannot stand in for a decision',()=>{
 const before=point({at:1000,coreCount:4,resource:200,skills:{frost:skill(''),fire:skill('')}});
 const after=point({phase:'post-command'});assert.equal(classifyWindow(window,[before,after]).classification,'UNKNOWN');
});
test('truncated empty is separate and actual damage remains observed only',()=>{
 assert.equal(classifyWindow({...window,end:2000,observedMs:1000},[]).classification,'truncated-no-damage');
 assert.equal(classifyWindow({...window,effectiveDamage:10},[]).classification,'observed-damage');
});
test('missing contemporary target admission stays unknown',()=>{
 const r=classifyWindow(window,[point({resource:200,skills:{frost:skill(null,''),fire:skill(null,'')}})]);
 assert.equal(r.firstReasonCounts['admission:UNKNOWN'],2);assert.equal(r.firstOwnReady.key,'frost');assert.equal(r.firstFullAdmission,null);
});
const sampleFixture=()=>{const b={input:{mageActor:'player'},playerIssued:{resourceMax:200,skills:[{id:'f',key:'frost',castMs:1500,cost:150,target:'enemy'}]},
 core:{now:100,events:[{at:100,type:'cast-launched',actorId:'player',skillId:'f'}]},
 training:[{at:100,kind:'ai-observe',actor:'player',observation:{resource:50,healthRatio:1,controlled:false,position:[0,0],direction:[0,0],enemy:null,skills:{frost:{ready:false}}}}],
 diagnostics:[{sequence:0,phase:'pre-decision',actor:'player',at:100,coreCount:1,trainingCount:1,resource:50,healthRatio:1,controlled:false,position:[0,0],direction:[0,0],enemyVisible:false,pending:null,skills:{frost:{ownReady:false,ownFirstReason:'resource',admissionFirstReason:null,castMs:1500,cost:150}}}]};
 b.diagnostics.push({...b.diagnostics[0],sequence:1,phase:'post-ai-boundary'});return b;};
test('sample audit rejects wrong sequence, pre-debit data, hidden geometry and misbound trace',()=>{
 assert.equal(auditSamples(sampleFixture()).length,2);
 for(const mutate of [b=>b.diagnostics[0].sequence=1,b=>b.diagnostics[0].resource=200,b=>b.diagnostics[0].skills.frost.admissionFirstReason='',b=>b.diagnostics[0].trainingCount=0,b=>b.diagnostics.push({...b.diagnostics[0],sequence:1})]){
  const b=sampleFixture();mutate(b);assert.throws(()=>auditSamples(b));
 }
});

test('Classic opt-in binds ratio to independently reduced resource without relaxing v4',()=>{
 const b=sampleFixture(),o=b.training[0].observation;delete o.resource;o.resourceRatio=0.25;
 assert.equal(auditSamples(b,{classicResourceRatio:true}).length,2);assert.throws(()=>auditSamples(b));
 const bad=structuredClone(b);bad.training[0].observation.resourceRatio=0.5;assert.throws(()=>auditSamples(bad,{classicResourceRatio:true}));
 const mixed=structuredClone(b);mixed.training[0].observation.policy='RH-UE-TACTICS-v4';assert.throws(()=>auditSamples(mixed,{classicResourceRatio:true}));
 const absolute=sampleFixture();assert.throws(()=>auditSamples(absolute,{classicResourceRatio:true}));
});
test('non-basic post-command and AI boundary completeness reject missing, duplicate and same-ms misbinding',()=>{
 const make=()=>{const b=sampleFixture();b.training.push({at:100,kind:'command',actor:'player',type:'move',key:'',result:{ok:true}});
  b.diagnostics[1].trainingCount=2;b.diagnostics.splice(1,0,{...b.diagnostics[1],phase:'post-command'});b.diagnostics.forEach((s,i)=>s.sequence=i);return b;};
 assert.equal(auditSamples(make()).length,3);
 for(const mutate of [b=>b.diagnostics.splice(1,1),b=>b.diagnostics.splice(1,0,{...b.diagnostics[1]}),b=>b.diagnostics[1].trainingCount=1,b=>b.diagnostics.pop()]){
  const b=make();mutate(b);b.diagnostics.forEach((s,i)=>s.sequence=i);assert.throws(()=>auditSamples(b));
 }
});
