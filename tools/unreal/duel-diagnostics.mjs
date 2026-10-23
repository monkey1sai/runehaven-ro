import assert from 'node:assert/strict';

const ids = ['player', 'enemy'];
const finite = (value, label) => {
  assert(Number.isFinite(value) && value >= 0, `Invalid ${label}`);
  return value;
};
const close = (a, b, label) => assert(Math.abs(a - b) < 1e-7, `${label}: ${a} != ${b}`);

// Read-only reduction of authoritative events. Event order is never sorted.
export function diagnoseBout(bout) {
  const end = finite(bout.core.now, 'end');
  const state = {}, skills = new Map(), windows = [], damage = [], deaths = [];
  for (const id of ids) {
    const issued = bout[`${id}Issued`];
    const cap = finite(issued.resourceMax, 'resource cap');
    for (const s of issued.skills) {
      assert(!skills.has(s.id) && s.id.startsWith(`rh:duel/v1/${id}/`), 'Skill ownership / duplicate');
      finite(s.cost, 'skill cost');
      skills.set(s.id, {...s, owner: id});
    }
    const costs = issued.skills.filter(s => s.key !== 'basic' && s.effects.some(e => e.type === 'damage')).map(s => s.cost);
    assert(costs.length && Math.min(...costs) > 0, 'Missing paid damage skill');
    state[id] = {health: finite(issued.profile.quantities.health, 'HP'), resource: cap,
      cap, damageCost: Math.min(...costs), spent: 0, restored: 0, lowResourceMs: 0,
      aliveMs: 0, recoverStarted: 0, recoverCompleted: 0, recoverCancelled: 0,
      recoverInterrupted: 0, recoverFailed: 0, effectiveDamageDealt: 0, effectiveDamageTaken: 0};
  }
  let last = 0;
  const integrate = at => {
    finite(at, 'event time'); assert(at >= last && at <= end, 'Unordered / out-of-range event');
    for (const id of ids) if (state[id].health > 0) {
      state[id].aliveMs += at - last;
      if (state[id].resource < state[id].damageCost) state[id].lowResourceMs += at - last;
    }
    last = at;
  };
  for (const [index, e] of bout.core.events.entries()) {
    integrate(e.at);
    assert(ids.includes(e.actorId), 'Unknown event actor');
    const s = state[e.actorId], skill = e.skillId ? skills.get(e.skillId) : null;
    // aura-removed uses its source skill, which can belong to the other actor.
    if (e.skillId) assert(skill, 'Unknown event skill');
    if (e.type.startsWith('cast-')) assert(skill?.owner === e.actorId, 'Cast skill owner');
    if (e.type === 'cast-launched') {
      s.resource -= skill.cost; s.spent += skill.cost;
    }
    if (e.type === 'resource-restored') {
      assert(skill?.owner === e.actorId && skill.effects.some(x => x.type === 'resource'), 'Invalid restoration');
      const amount = finite(Number(e.detail), 'resource amount');
      s.resource += amount; s.restored += amount;
      if (skill.key === 'recover') s.recoverCompleted++;
    }
    if (skill?.key === 'recover') {
      if (e.type === 'cast-started') s.recoverStarted++;
      if (e.type === 'cast-cancelled') {
        s.recoverCancelled++;
        if (e.detail === 'interrupt') s.recoverInterrupted++;
      }
      if (e.type === 'cast-failed') s.recoverFailed++;
    }
    assert(s.resource >= -1e-7 && s.resource <= s.cap + 1e-7, 'Resource ledger out of bounds');
    if (e.type === 'damage') {
      assert(ids.includes(e.targetId) && e.targetId !== e.actorId, 'Invalid damage target');
      const target = state[e.targetId], raw = finite(Number(e.detail), 'damage');
      const effective = Math.min(target.health, raw);
      target.health -= effective; target.effectiveDamageTaken += effective; s.effectiveDamageDealt += effective;
      damage.push({index, at: e.at, actor: e.actorId, target: e.targetId, raw, effective});
    }
    if (e.type === 'death') {close(s.health, 0, 'Death HP'); deaths.push({index, at: e.at, actor: e.actorId});}
    if (e.type === 'interrupted' || e.type === 'control-applied') {
      assert(ids.includes(e.targetId) && e.targetId !== e.actorId, 'Invalid counter target');
      windows.push({index, at: e.at, type: e.type, actor: e.actorId, target: e.targetId});
    }
  }
  integrate(end);
  for (const id of ids) {
    const finals = bout.core.actors.filter(a => a.id === id); assert.equal(finals.length, 1);
    close(state[id].resource, finals[0].resource, `${id} final resource`);
    close(state[id].health, finals[0].health, `${id} final HP`);
  }
  for (const w of windows) {
    const death = deaths.find(d => d.index > w.index);
    w.end = Math.min(end, w.at + 5000, death?.at ?? end);
    w.observedMs = w.end - w.at;
    const hits = damage.filter(d => d.index > w.index && d.at <= w.end &&
      d.actor === w.actor && d.target === w.target && d.effective > 0);
    w.firstDamageDelayMs = hits.length ? hits[0].at - w.at : null;
    w.effectiveDamage = hits.reduce((sum, d) => sum + d.effective, 0);
    w.targetDied = deaths.some(d => d.index > w.index && d.at <= w.end && d.actor === w.target);
  }
  return {durationMs: end, actors: state, windows};
}

export function compareThirtySecondPrefix(long, old) {
  assert.deepEqual(long.input, old.input, 'Input drift');
  for (const key of ['playerIssued', 'enemyIssued']) assert.deepEqual(long[key], old[key], `${key} drift`);
  for (const [key, current, prior] of [
    ['core', long.core.events, old.core.events], ['attack', long.attack, old.attack],
    ['eligibility', long.eligibility, old.eligibility], ['training', long.training, old.training],
  ]) assert.deepEqual(current.filter(e => e.at <= 30000), prior, `${key} 30s prefix differs`);
  if (old.core.now < 30000) for (const key of ['core', 'rng', 'finalPositions'])
    assert.deepEqual(long[key], old[key], `Early terminal ${key} differs`);
  return true;
}
