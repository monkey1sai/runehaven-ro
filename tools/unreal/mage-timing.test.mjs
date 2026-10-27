import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {json} from './custom-balance.mjs';
import {mageInventory,timingLedger,magePairs} from './mage-timing.mjs';
const read=p=>readFileSync(new URL(p,import.meta.url));
const config=json(read('../../unreal/Runehaven/SourceData/custom-comparison-v1.json'));
const fixture=json(gunzipSync(read('../../docs/qa/unreal-custom-balance-20261027/matrix/cases/custom-custom-a-magician-magician-aggressive-1.json.gz')));

test('mage inventory is exact108 historical-compatible inputs and rejects seed or price drift',()=>{
  const rows=mageInventory(config);assert.equal(rows.length,108);assert(rows.every(r=>r.playerInput.job==='magician'));assert.equal(new Set(rows.map(r=>r.preset)).size,3);
  const bad=structuredClone(config);bad.seeds[0]=2;assert.throws(()=>mageInventory(bad));
  const cost=structuredClone(config);cost.customBuilds.magician[1].stats[0]++;assert.throws(()=>mageInventory(cost));
});
test('actual engine recovery and interrupt ledger matches final resource',()=>{
  const r=timingLedger(fixture);assert(r.recoveries.length>0);assert(r.interrupts.length>0);
  assert.equal(r.metrics.recoverStarted,r.metrics.recoverCompleted+r.metrics.recoverInterrupted+r.metrics.recoverCancelled+r.metrics.recoverFailed+r.metrics.recoverPending);
  assert(r.interrupts.every(i=>i.remainingMs>=0&&i.elapsedMs>=0));
  const bad=structuredClone(fixture);bad.core.actors.find(a=>a.id==='player').resource++;assert.throws(()=>timingLedger(bad));
  const wrong=structuredClone(fixture);wrong.core.events.find(e=>e.type==='resource-restored'&&e.actorId==='player').detail='999999';assert.throws(()=>timingLedger(wrong));
});
test('same-ms interrupt must bind the immediately cancelled target cast',()=>{
  const b=structuredClone(fixture);const idx=b.core.events.findIndex(e=>e.type==='cast-cancelled'&&e.detail==='interrupt');assert(idx>=0);b.core.events.splice(idx,1);assert.throws(()=>timingLedger(b));
});
test('pairing keeps all36contexts and rejects missing duplicate or opponent drift',()=>{
  const expected=mageInventory(config),make=()=>expected.map(input=>({input,enemyHash:JSON.stringify(input.enemyInput),spent:135,metrics:{paid:100}}));
  assert.equal(magePairs(make(),expected).length,72);assert.throws(()=>magePairs(make().slice(1),expected));
  const dup=make();dup[1]=dup[0];assert.throws(()=>magePairs(dup,expected));
  const enemy=make();enemy.find(r=>r.input.preset==='custom-a').enemyHash='drift';assert.throws(()=>magePairs(enemy,expected));
});
