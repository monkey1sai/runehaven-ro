import assert from 'node:assert/strict';
import {inventory,auditCase} from './custom-balance.mjs';
import {auditSamples,classifyWindow} from './report-counter-windows.mjs';

export function mageInventory(config) {
  const rows=inventory(config).filter(c=>c.playerInput.job==='magician'&&['baseline','custom-a','custom-b'].includes(c.preset));
  assert.equal(rows.length,108);assert.equal(new Set(rows.map(c=>c.caseId)).size,108);return rows;
}

// Authoritative event order, including same-ms cancellation before interrupted.
// Restored amount is actual; only a completed restoration can have cap clipping.
export function timingLedger(bout,actor='player') {
  const issued=bout[`${actor}Issued`],skills=new Map(issued.skills.map(s=>[s.id,s]));
  const other=actor==='player'?'enemy':'player',otherSkills=new Map(bout[`${other}Issued`].skills.map(s=>[s.id,s]));
  let resource=issued.resourceMax;const pending=new Map(),recoveries=[],interrupts=[],cancelled=new Map();
  for(const [index,e] of bout.core.events.entries()) {
    const pendingKey=JSON.stringify([e.actorId,e.skillId]);
    if(e.type==='cast-started')pending.set(pendingKey,{index,at:e.at,skillId:e.skillId});
    if(e.actorId===actor&&e.type==='cast-launched')resource-=skills.get(e.skillId).cost;
    if(e.actorId===actor&&e.type==='resource-restored') {
      const skill=skills.get(e.skillId),actual=Number(e.detail),nominal=skill.effects.filter(x=>x.type==='resource').reduce((n,x)=>n+x.amount,0);
      assert(Number.isFinite(actual)&&actual>=0&&actual===Math.min(nominal,issued.resourceMax-resource),'Invalid cap-clipped restoration');
      resource+=actual;
      if(skill.key==='recover'){
        const r=recoveries.findLast(r=>r.skillId===e.skillId&&r.outcome==='launched');assert(r,'Restoration without recovery launch');
        Object.assign(r,{outcome:'completed',restored:actual,nominal,capClipped:nominal-actual,restoreIndex:index});
      }
    }
    if(e.type==='cast-cancelled')cancelled.set(e.actorId,{index,...e});
    if(e.actorId===actor&&skills.get(e.skillId)?.key==='recover') {
      if(e.type==='cast-started')recoveries.push({startIndex:index,at:e.at,skillId:e.skillId,outcome:'pending',end:null,restored:0,capClipped:0});
      if(['cast-launched','cast-cancelled','cast-failed'].includes(e.type)) {
        const r=recoveries.findLast(r=>r.skillId===e.skillId&&r.outcome==='pending');assert(r,'Recovery terminal without start');
        Object.assign(r,{outcome:e.type==='cast-launched'?'launched':e.type==='cast-failed'?'failed':e.detail==='interrupt'?'interrupted':'cancelled',end:e.at,endIndex:index,reason:e.detail??null});
      }
    }
    if(e.type==='interrupted') {
      const c=cancelled.get(e.targetId);assert(c&&c.at===e.at&&c.index<index&&c.detail==='interrupt','Interrupted event missing same-time prior cancellation');
      const start=pending.get(JSON.stringify([e.targetId,c.skillId]));assert(start,'Interrupted cast binding');
      const skill=(e.targetId===actor?skills:otherSkills).get(c.skillId);assert(skill&&skill.castMs>0,'Invalid interrupted skill');
      if(e.actorId===actor||e.targetId===actor)interrupts.push({index,at:e.at,actor:e.actorId,target:e.targetId,castKey:skill.key,startIndex:start.index,cancelIndex:c.index,elapsedMs:e.at-start.at,remainingMs:start.at+skill.castMs-e.at});
    }
    // An instant interrupt can launch while a different cast remains pending.
    if(['cast-launched','cast-cancelled','cast-failed'].includes(e.type)) {
      if(e.type!=='cast-cancelled'||e.detail!=='interrupt')pending.delete(pendingKey);
    }
    if(e.type==='interrupted')pending.delete(JSON.stringify([e.targetId,cancelled.get(e.targetId).skillId]));
    assert(resource>=0&&resource<=issued.resourceMax,'Timing ledger resource bounds');
  }
  const final=bout.core.actors.find(a=>a.id===actor);assert.equal(resource,final.resource,'Timing ledger final resource');
  const count=outcome=>recoveries.filter(r=>r.outcome===outcome).length;
  assert(!count('launched'),'Recovery launch without restoration');
  return {recoveries,interrupts,metrics:{recoverStarted:recoveries.length,recoverCompleted:count('completed'),recoverInterrupted:count('interrupted'),recoverCancelled:count('cancelled'),recoverFailed:count('failed'),recoverPending:count('pending'),capClipped:recoveries.reduce((n,r)=>n+r.capClipped,0),
    interruptSuccess:interrupts.filter(x=>x.actor===actor).length,interruptedOwnCasts:interrupts.filter(x=>x.target===actor).length,
    interruptMissed:bout.core.events.filter(e=>e.actorId===actor&&e.type==='interrupt-missed').length}};
}

export function analyzeMage(bout,catalog) {
  assert.equal(bout.input.playerInput.job,'magician');
  const base=auditCase(bout,catalog),samples=auditSamples({...bout,input:{...bout.input,mageActor:'player'}},{classicResourceRatio:true}),timing=timingLedger(bout);
  const windows=base.diagnostic.windows.filter(w=>w.actor==='player').map(w=>{
    const launches=bout.core.events.flatMap((e,index)=>index>w.index&&e.at<=w.end&&e.actorId==='player'&&e.type==='cast-launched'?[{index,at:e.at,skillId:e.skillId}]:[]);
    return {...classifyWindow(w,samples),firstLaunch:launches[0]??null,truncation:w.observedMs===5000?'full':bout.core.events.some(e=>e.type==='death'&&e.at===w.end)?'death':'terminal'};
  });
  return {...base,sampleCount:samples.length,windows,timing,metrics:{...base.metrics,...timing.metrics,
    counterWindows:windows.length,fullWindows:windows.filter(w=>w.observedMs===5000).length,damagingWindows:windows.filter(w=>w.effectiveDamage>0).length,killWindows:windows.filter(w=>w.targetDied).length}};
}

export function magePairs(rows,expected) {
  assert.equal(rows.length,108);assert.equal(new Set(rows.map(r=>r.input.caseId)).size,108);
  assert.deepEqual(rows.map(r=>r.input),expected,'Complete ordered inventory');
  const groups=new Map();for(const r of rows){const i=r.input,k=JSON.stringify([i.enemyInput.job,i.enemyStyle,i.seed,i.swappedSpawns]);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}
  assert.equal(groups.size,36);const pairs=[];
  for(const [context,rs] of groups){assert.deepEqual(rs.map(r=>r.input.preset),['baseline','custom-a','custom-b']);const a=rs[0];
    for(const b of rs.slice(1)){assert.equal(a.enemyHash,b.enemyHash);assert.equal(a.spent,b.spent);pairs.push({context:JSON.parse(context),baseline:a.input.caseId,candidate:b.input.caseId,build:b.input.preset,delta:Object.fromEntries(Object.keys(a.metrics).map(k=>[k,b.metrics[k]-a.metrics[k]]))});}
  }assert.equal(pairs.length,72);return pairs;
}
