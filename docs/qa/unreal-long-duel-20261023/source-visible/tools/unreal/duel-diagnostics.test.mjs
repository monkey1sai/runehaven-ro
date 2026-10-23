import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnoseBout, compareThirtySecondPrefix} from './duel-diagnostics.mjs';

const skill = (id, key, cost, type) => ({id: `rh:duel/v1/${id}/${key}`, key, cost, effects: [{type}]});
const issued = id => ({resourceMax: 10, profile: {quantities: {health: 100}}, skills:
  [skill(id, 'fire', 5, 'damage'), skill(id, 'recover', 0, 'resource'), skill(id, 'interrupt', 0, 'interrupt'), skill(id, 'control', 0, 'control')]});
const event = (at, type, actorId, key, targetId, detail) => ({at, type, actorId,
  ...(key ? {skillId: `rh:duel/v1/${actorId}/${key}`} : {}), ...(targetId ? {targetId} : {}), ...(detail !== undefined ? {detail: String(detail)} : {})});
const fixture = (events, now = 10000, player = {}, enemy = {}) => ({playerIssued: issued('player'), enemyIssued: issued('enemy'),
  core: {now, events, actors: [{id: 'player', health: 100, resource: 10, ...player}, {id: 'enemy', health: 100, resource: 10, ...enemy}]}});

test('exact affordability, zero resource, same-time spending and actual capped restoration', () => {
  const b = fixture([event(1000, 'cast-launched', 'player', 'fire'), event(2000, 'cast-launched', 'player', 'fire'),
    event(4000, 'cast-started', 'player', 'recover'), event(6000, 'cast-launched', 'player', 'recover'),
    event(6000, 'resource-restored', 'player', 'recover', 'player', 10)]);
  const a = diagnoseBout(b).actors.player;
  assert.equal(a.lowResourceMs, 4000); assert.equal(a.aliveMs, 10000);
  assert.equal(a.spent, 10); assert.equal(a.restored, 10); assert.equal(a.recoverStarted, 1); assert.equal(a.recoverCompleted, 1);
});
test('recover interruption is a cancellation subset, not a second failure', () => {
  const b = fixture([event(100, 'cast-started', 'player', 'recover'), event(400, 'cast-cancelled', 'player', 'recover', 'player', 'interrupt')]);
  const a = diagnoseBout(b).actors.player;
  assert.equal(a.recoverCancelled, 1); assert.equal(a.recoverInterrupted, 1); assert.equal(a.recoverFailed, 0);
});
test('overlapping windows retain indices, include 5000ms boundary and cap lethal overkill', () => {
  const b = fixture([event(1000, 'damage', 'player', 'fire', 'enemy', 10),
    event(1000, 'interrupted', 'player', 'interrupt', 'enemy'), event(1000, 'damage', 'player', 'fire', 'enemy', 20),
    event(1001, 'control-applied', 'player', 'control', 'enemy'), event(6000, 'damage', 'player', 'fire', 'enemy', 999),
    event(6000, 'death', 'enemy')], 6000, {}, {health: 0});
  const d = diagnoseBout(b); assert.equal(d.actors.enemy.aliveMs, 6000);
  assert.equal(d.windows[0].firstDamageDelayMs, 0); assert.equal(d.windows[0].effectiveDamage, 90);
  assert.equal(d.windows[1].effectiveDamage, 70); assert.equal(d.windows[1].targetDied, true);
  assert.equal(d.actors.player.effectiveDamageDealt, 100);
});
test('no pursuit is null; shortened window is retained, death truncates alive time', () => {
  const b = fixture([event(1000, 'interrupted', 'player', 'interrupt', 'enemy'),
    event(1100, 'damage', 'enemy', 'fire', 'player', 100), event(1100, 'death', 'player')], 1200, {health: 0});
  const d = diagnoseBout(b); assert.equal(d.windows[0].firstDamageDelayMs, null);
  assert.equal(d.windows[0].observedMs, 100); assert.equal(d.windows[0].targetDied, false);
  assert.equal(d.actors.player.aliveMs, 1100);
});
test('invalid ledger, unknown skill, time order, and final HP are rejected', () => {
  for (const b of [fixture([event(100, 'resource-restored', 'player', 'recover', 'player', 1)]),
    fixture([event(100, 'cast-launched', 'player', 'unknown')]),
    fixture([event(100, 'cast-started', 'player', 'fire'), event(99, 'cast-started', 'player', 'fire')]),
    fixture([], 10000, {health: 99}), fixture([], 10000, {resource: 9}),
    fixture([event(1, 'cast-launched', 'player', 'fire'), event(2, 'cast-launched', 'player', 'fire'), event(3, 'cast-launched', 'player', 'fire')])])
    assert.throws(() => diagnoseBout(b));
});
test('30-second prefix includes boundary events in original order; rejects drift', () => {
  const old = {...fixture([], 30000), input: {}, attack: [], eligibility: [], training: [{at: 30000, x: 1}, {at: 30000, x: 2}], rng: {}, finalPositions: {}};
  const long = structuredClone(old); long.core.now = 120000; long.training.push({at: 30001, x: 3});
  assert.equal(compareThirtySecondPrefix(long, old), true);
  [long.training[0], long.training[1]] = [long.training[1], long.training[0]];
  assert.throws(() => compareThirtySecondPrefix(long, old));
});
