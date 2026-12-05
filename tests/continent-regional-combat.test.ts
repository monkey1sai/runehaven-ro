import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { expect, it } from 'vitest';
import { continentEncounters, continentOpponent, fieldCreatures } from '../src/data/world/continent-encounters';
import { createMillCombat, millCombatStats } from '../src/scenes/harbor/mill-combat';

const stats = millCombatStats({ job: 'barbarian', wins: 0, ringEquipped: false, ringTier: 0 });
const enemy = new Vector3(11, 0, 40);
const close = { player: { x: 11, z: 42 }, enemy };

function authoredClips(path: string) {
  const bytes = readFileSync(new URL('../assets_raw/world/harbor/pilot/' + path + '/creature.glb', import.meta.url));
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12))) as {
    animations: { name: string; samplers: { input: number }[] }[];
    accessors: { min: number[]; max: number[] }[];
  };
  return new Map(gltf.animations.map(({ name, samplers }) => {
    const timelines = samplers.map(sampler => gltf.accessors[sampler.input]);
    return [name, { start: Math.min(...timelines.map(input => input.min[0])), end: Math.max(...timelines.map(input => input.max[0])) }];
  }));
}

it.each([
  ['shore-quality/millstone-beetle-front-window', 'continent-mineral-beetle'],
  ['mooring-heron', 'continent-frost-heron'],
])('preserves rigged move durations and starts every exported clip immediately in %s → %s', (source, revised) => {
  const original = authoredClips(source);
  const variant = authoredClips(revised);
  expect([...variant.keys()].sort()).toEqual(['Action', 'Hit', 'Idle', 'Run']);
  for (const [name, timing] of variant) {
    expect(timing.start).toBeCloseTo(0, 4);
    const baseline = original.get(name)!;
    expect(timing.end - timing.start).toBeCloseTo(baseline.end - baseline.start, 4);
  }
});

it('gives mine beetles distinct models, a centered tremor and an opportunity to defeat their armor', () => {
  expect(fieldCreatures.mineralBeetle.url).not.toEqual(fieldCreatures.beetle.url);
  const mine = continentOpponent(continentEncounters.find(territory => territory.species === 'mineralBeetle')!);
  const battle = createMillCombat(stats, mine);
  battle.engage();
  battle.attack(close);
  expect(battle.step(stats.windupMs, close)).toContainEqual({ type: 'player-hit', amount: Math.round(stats.skillDamage * 0.68) });
  expect(battle.step(mine.firstWarningMs - stats.windupMs, close)).toContainEqual({
    type: 'enemy-warn', center: { x: 11, z: 40 }, radius: mine.warningRadius, remainingMs: mine.warningMs,
  });
  expect(battle.read().shellOpen).toBe(false);
  const outside = { ...close, player: { x: 11, z: 43.3 } };
  expect(battle.step(mine.warningMs, outside)).toContainEqual({ type: 'enemy-dodge' });
  expect(battle.read().shellOpen).toBe(true);
  battle.step(stats.cooldownMs - mine.firstWarningMs - mine.warningMs, outside);
  battle.attack(close);
  expect(battle.step(stats.windupMs, close)).toContainEqual({ type: 'player-hit', amount: stats.skillDamage });
  battle.step(1700, outside);
  expect(battle.read().shellOpen).toBe(false);
});

it('gives frost herons distinct models and a fixed lane that rewards lateral movement', () => {
  expect(fieldCreatures.frostHeron.url).not.toEqual(fieldCreatures.heron.url);
  const bird = continentOpponent(continentEncounters.find(territory => territory.species === 'frostHeron')!);
  const frost = () => {
    const battle = createMillCombat(stats, bird);
    battle.engage();
    expect(battle.step(bird.firstWarningMs, close)).toContainEqual({
      type: 'enemy-warn', center: { x: 11, z: 40 }, radius: bird.warningRadius, remainingMs: bird.warningMs,
      lane: { length: bird.laneLength, forward: { x: 0, z: 1 } },
    });
    return battle;
  };
  const sidestep = frost();
  expect(sidestep.step(bird.warningMs, { ...close, player: { x: 12.1, z: 42 } })).toContainEqual({ type: 'enemy-dodge' });
  expect(sidestep.read().playerHp).toBe(stats.maxHp);
  const retreatInLane = frost();
  expect(retreatInLane.step(bird.warningMs, { ...close, player: { x: 11, z: 45.9 } })).toContainEqual({ type: 'enemy-hit', amount: bird.enemyDamage });
});
import { readFileSync } from 'node:fs';
