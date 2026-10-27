import assert from 'node:assert/strict';
import {inventory,auditCase} from './custom-balance.mjs';
import {timingLedger} from './mage-timing.mjs';
export const variants=['control','reserve','recovery','followup','combined'];
export function strategyInventory(config){
  const rows=inventory(config).filter(c=>c.playerInput.job==='magician'&&['custom-a','custom-b'].includes(c.preset)).flatMap(c=>variants.map(strategy=>({...c,baseCaseId:c.caseId,caseId:c.caseId+'-'+strategy,strategy})));
  assert.equal(rows.length,360);assert.equal(new Set(rows.map(c=>c.caseId)).size,360);return rows;
}
export function burstWindows(bout){
  const skills=new Map(bout.playerIssued.skills.map(s=>[s.id,s])),events=bout.core.events,windows=[],damage=[];
  const hp={player:bout.playerIssued.profile.quantities.health,enemy:bout.enemyIssued.profile.quantities.health};
  for(const [index,e] of events.entries()){
    if(e.type==='damage'){const effective=Math.min(hp[e.targetId],Number(e.detail));hp[e.targetId]-=effective;damage.push({index,...e,effective});}
    if(e.type==='cast-launched'&&e.actorId==='player'&&skills.get(e.skillId)?.key==='burst'){
      const duration=skills.get(e.skillId).effects.find(x=>x.type==='modifier'&&x.kind==='attack').durationMs;
      const death=events.find((x,i)=>i>index&&x.type==='death');
      const expiresAt=e.at+duration,end=Math.min(expiresAt,bout.core.now,death?.at??Infinity);
      // Core expires auras before launch at the same millisecond. Death damage stays included.
      const inside=(x,i)=>i>index&&x.at<expiresAt&&x.at<=end;
      const launches=events.flatMap((x,i)=>inside(x,i)&&x.type==='cast-launched'&&x.actorId==='player'&&['frost','fire'].includes(skills.get(x.skillId)?.key)?[{index:i,at:x.at,key:skills.get(x.skillId).key}]:[]);
      windows.push({index,at:e.at,expiresAt,end,observedMs:end-e.at,launches,firstMainDelayMs:launches.length?launches[0].at-e.at:null});
    }
  }
  for(const w of windows){w.effectiveDamage=damage.filter(d=>d.index>w.index&&d.at<w.expiresAt&&d.at<=w.end&&d.actorId==='player').reduce((n,d)=>n+d.effective,0);w.mainDamage=damage.filter(d=>d.index>w.index&&d.at<w.expiresAt&&d.at<=w.end&&d.actorId==='player'&&['frost','fire'].includes(skills.get(d.skillId)?.key)).reduce((n,d)=>n+d.effective,0);}
  return windows;
}
export function auditStrategyTrace(bout){
  const variant=bout.input.strategy,reserve=['reserve','combined'].includes(variant),followup=['followup','combined'].includes(variant),own=new Map(bout.playerIssued.skills.map(s=>[s.key,s]));let observation=null,executions=0,rejections=0;
  for(const e of bout.training){if(e.actor!=='player')continue;
    if(e.kind==='ai-observe'){
      observation=e.observation;assert.equal(observation.now,e.at);
      if(variant==='control'){assert(!('mageStrategy'in observation));continue;}
      assert.equal(observation.mageStrategy,variant);assert(Number.isFinite(observation.resource)&&observation.resource>=0);
      assert.deepEqual(Object.keys(observation.skills).sort(),[...own.keys()].sort());
      for(const [key,s] of own){const o=observation.skills[key];assert.equal(o.cost,s.cost);assert.equal(o.castMs,s.castMs);assert.equal(o.rangeCm,s.range*.1);assert.equal(o.effectMs,s.effects.find(x=>x.type==='modifier'&&x.kind==='attack')?.durationMs??0);}
    }
    if(e.kind==='ai-reject')rejections++;
    if(e.kind!=='ai-execute'||e.type!=='cast')continue;
    assert(observation&&observation.now===e.at,'Execute requires same-boundary observation');executions++;
    if(reserve&&['control','burst','frost','fire'].includes(e.key))assert(observation.resource-own.get(e.key).cost>=own.get('interrupt').cost,'Reserve at command admission');
    if(reserve&&e.key==='interrupt'){const c=observation.enemy?.cast;assert(c?.interruptible&&c.endsAt>e.at);assert.equal(c.key,e.expectedCast.key);assert.equal(c.startedAt,e.expectedCast.startedAt);assert(Math.hypot(observation.position[0]-observation.enemy.position[0],observation.position[1]-observation.enemy.position[1])<=own.get('interrupt').range*.1);}
    if(e.reason==='strategy-recover'){assert(['recovery','combined'].includes(variant));assert(observation.burstUntil<=e.at&&observation.enemy&&!observation.enemy.cast&&!observation.enemy.burst&&!observation.enemy.controlled);assert(observation.resource<own.get('interrupt').cost+2*Math.min(own.get('frost').cost,own.get('fire').cost));}
    if(followup&&e.key==='burst'){
      assert.equal(e.followupDelay,400);assert(observation.enemy);assert(['frost','fire'].some(k=>{const s=own.get(k);return observation.skills[k].ready&&Math.hypot(observation.position[0]-observation.enemy.position[0],observation.position[1]-observation.enemy.position[1])<=s.range*.1&&observation.resource-own.get('burst').cost-s.cost>=(reserve?own.get('interrupt').cost:0)&&400+s.castMs<own.get('burst').effects.find(x=>x.type==='modifier'&&x.kind==='attack').durationMs;}));
    }
    if(e.reason==='strategy-followup')assert(observation.burstUntil>e.at+own.get(e.key).castMs);
  }
  return {executions,rejections};
}
export function analyzeStrategy(bout,catalog){
  const base=auditCase(bout,catalog),timing=timingLedger(bout),burst=burstWindows(bout),trace=auditStrategyTrace(bout);
  return {...base,timing,burst,trace,metrics:{...base.metrics,...timing.metrics,aiRejected:trace.rejections,burstWindows:burst.length,burstMainLaunches:burst.reduce((n,w)=>n+w.launches.length,0),burstWithoutMain:burst.filter(w=>!w.launches.length).length,burstEffectiveDamage:burst.reduce((n,w)=>n+w.effectiveDamage,0),burstMainDamage:burst.reduce((n,w)=>n+w.mainDamage,0)}};
}
export function strategyPairs(rows,expected){
  assert.equal(rows.length,360);assert.deepEqual(rows.map(r=>r.input),expected);const groups=new Map();for(const r of rows){const k=r.input.baseCaseId;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}assert.equal(groups.size,72);const pairs=[];
  for(const [context,rs] of groups){assert.deepEqual(rs.map(r=>r.input.strategy),variants);const a=rs[0];for(const b of rs.slice(1)){assert.equal(a.enemyHash,b.enemyHash);assert.equal(a.spent,b.spent);pairs.push({context,baseline:a.input.caseId,candidate:b.input.caseId,strategy:b.input.strategy,before:{outcome:a.outcome,...a.metrics},after:{outcome:b.outcome,...b.metrics},delta:Object.fromEntries(Object.keys(a.metrics).map(k=>[k,b.metrics[k]-a.metrics[k]]))});}}assert.equal(pairs.length,288);return pairs;
}
