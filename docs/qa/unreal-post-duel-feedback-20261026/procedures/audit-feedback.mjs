import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const [run,output]=process.argv.slice(2);assert(run&&output);
const read=p=>{const b=readFileSync(p);return JSON.parse(b.toString(b[0]===255&&b[1]===254?'utf16le':'utf8').replace(/^\uFEFF/,''));};
const records=[];
for(const name of ['round-one','round-two']){
 const history=read(`${run}/${name}-summary.json`),r=history.rounds.at(-1),core=read(`${run}/${name}-core.json`),trace=read(`${run}/${name}-trace.json`);
 const own=core.actors.find(a=>a.id==='player'),costs=Object.fromEntries(r.issued.skills.map(s=>[s.id,s.cost]));
 const ownEvents=core.events.filter(e=>e.actorId==='player'),sum=(type,fn=()=>1)=>ownEvents.filter(e=>e.type===type).reduce((n,e)=>n+fn(e),0);
 const expected={damage:sum('damage',e=>Number(e.detail)),paid:sum('cast-launched',e=>{assert(e.skillId in costs);return costs[e.skillId];}),restored:sum('resource-restored',e=>Number(e.detail)),interrupts:sum('interrupted'),emptyInterrupts:sum('interrupt-missed'),controls:sum('control-applied'),cancelled:sum('cast-cancelled'),resourceStart:r.issued.resourceMax,resourceEnd:own.resource};
 assert.deepEqual(r.metrics,expected);assert.equal(expected.resourceStart-expected.paid+expected.restored,expected.resourceEnd);
 const seen=new Set();for(const e of r.events){assert(!seen.has(e.index));seen.add(e.index);const raw=core.events[e.index];for(const [k,v] of Object.entries(e))if(k!=='index')assert.deepEqual(v,raw[k]);}
 assert.equal(r.outcome,'stopped');assert.equal(r.durationMs,core.now);assert(!JSON.stringify(r).includes('gcdUntil'));assert(trace.some(t=>t.kind==='command'&&t.actor==='player'&&t.result.ok));
 records.push({name,build:r.context.build,durationMs:r.durationMs,metrics:expected,eventCount:core.events.length,observedOwnEvents:r.events.length});
}
assert.equal(records[0].metrics.interrupts,1);assert(records[0].metrics.damage>0);assert.equal(records[1].metrics.emptyInterrupts,1);assert(records[1].metrics.resourceEnd<150);
const two=read(`${run}/round-two-summary.json`);assert.equal(two.rounds.length,2);assert(two.comparison.startsWith('Different setup'));
const third=read(`${run}/history-after-third.json`);assert.equal(third.rounds.length,2);assert.deepEqual(third.rounds[0],two.rounds[1]);assert(third.comparison.startsWith('Same setup'));
writeFileSync(output,JSON.stringify({status:'PASS',checkedAt:new Date().toISOString(),scope:'All effects in these two fixed visible fixtures remain visible; not a hidden-event total',records},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:'PASS',records}));
