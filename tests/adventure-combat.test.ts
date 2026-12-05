import { describe, expect, it } from 'vitest';
import type { RoBaseStats } from '../src/data/stats/types';
import type { HarborJob } from '../src/scenes/harbor/character-profile';
import { createMillCombat, MILL_COMBAT, millCombatStats, type MillCombatPositions } from '../src/scenes/harbor/mill-combat';

const floor = { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 };
const close: MillCombatPositions = {
  player: { x: 0, z: 2 }, enemy: { x: 0, z: 0 }, enemyFacing: { x: 0, z: 1 }, companion: { x: 1, z: 0 },
};
const rear = { ...close, enemyFacing: { x: 0, z: -1 } };
const enemy = { ...MILL_COMBAT, enemyMaxHp: 10_000, enemyDamage: 30 };

function stats(job: HarborJob, learnedSkills: string[] = [], allocation: Partial<RoBaseStats> = {}, baseLevel = 8) {
  return millCombatStats({ job, wins: 0, ringTier: 0, ringEquipped: false }, {
    baseLevel, jobLevel: 8, stats: { ...floor, ...allocation }, learnedSkills,
  });
}

function fight(job: HarborJob, learned: string[] = []) {
  const encounter = createMillCombat(stats(job, learned), enemy);
  encounter.engage();
  return encounter;
}

describe('adventure growth combat', () => {
  it('spends rage earned through a landed strike on the learned barbarian attack', () => {
    const battle = fight('barbarian', ['smash']);
    expect(battle.skillStatus('smash', close)).toMatchObject({ ready: false, reason: 'resource' });
    expect(battle.attack(close, 'smash')).toEqual([]);
    battle.attack(close);
    battle.step(1500, close);
    expect(battle.read().resource).toBe(350);
    expect(battle.attack(close, 'smash')[0]).toMatchObject({ type: 'player-start', skillKey: 'smash' });
    expect(battle.step(200, close)).toContainEqual(expect.objectContaining({ type: 'player-hit', skillKey: 'smash' }));
    expect(battle.read().resource).toBe(50);
  });

  it('charges and spends three holy power on the paladin verdict', () => {
    const battle = fight('paladin', ['verdict']);
    expect(battle.skillStatus('verdict', close).reason).toBe('secondary');
    for (let count = 0; count < 3; count++) {
      battle.attack(close);
      battle.step(4500, close);
    }
    expect(battle.read().secondary).toBe(3);
    battle.attack(close, 'verdict');
    expect(battle.step(200, close)).toContainEqual(expect.objectContaining({ type: 'player-hit', skillKey: 'verdict' }));
    expect(battle.read().secondary).toBe(0);
  });

  it('requires the assassin to start behind the target and stay behind until contact', () => {
    const battle = fight('assassin', ['backstab']);
    expect(battle.skillStatus('backstab', close).reason).toBe('rear');
    expect(battle.attack(close, 'backstab')).toEqual([]);
    expect(battle.attack(rear, 'backstab')).toContainEqual(expect.objectContaining({ type: 'player-start', skillKey: 'backstab' }));
    expect(battle.step(200, close)).toContainEqual({ type: 'player-miss', skillKey: 'backstab' });
    battle.step(1500, rear);
    battle.attack(rear, 'backstab');
    expect(battle.step(200, rear)).toContainEqual(expect.objectContaining({ type: 'player-hit', skillKey: 'backstab' }));
  });

  it('ticks the necromancer curse after application without continued line of sight', () => {
    const battle = fight('necromancer', ['corruption']);
    expect(battle.skillStatus('summon', close).reason).toBe('skill');
    battle.attack(close, 'corruption');
    expect(battle.step(700, close)).toContainEqual(expect.objectContaining({ type: 'player-effect', skillKey: 'corruption' }));
    const duration = battle.read().targetEffect;
    expect(duration?.kind).toBe('dot');
    expect(battle.step(2000, { ...close, lineOfSight: false })).toContainEqual(
      expect.objectContaining({ type: 'player-hit', skillKey: 'corruption' }),
    );
    expect(battle.read().targetEffect?.remainingMs).toBe(duration!.remainingMs - 2000);
    battle.step(duration!.remainingMs - 2000, close);
    expect(battle.read().targetEffect).toBeUndefined();
  });

  it('has the summoned skeleton attack the engaged enemy when the pet is in range', () => {
    const battle = fight('necromancer', ['summon', 'command']);
    expect(battle.skillStatus('command', close).reason).toBe('pet-missing');
    battle.attack(close, 'summon');
    const outOfPetRange = { ...close, companion: { x: 8, z: 0 } };
    battle.step(1300, outOfPetRange);
    expect(battle.read()).toMatchObject({ companionActive: true, companionAttacking: true });
    expect(battle.step(2000, outOfPetRange)).not.toContainEqual(expect.objectContaining({ type: 'pet-hit' }));
    expect(battle.step(2000, close)).toContainEqual(expect.objectContaining({ type: 'pet-hit' }));
    battle.attack(close, 'command');
    battle.step(200, close);
    expect(battle.read().companionAttacking).toBe(false);
    expect(battle.step(3000, close)).not.toContainEqual(expect.objectContaining({ type: 'pet-hit' }));
  });

  it('cancels a moving druid cast, then applies and expires a real root', () => {
    const battle = fight('druid', ['roots']);
    expect(battle.skillStatus('roots', { ...close, playerMoving: true }).reason).toBe('moving');
    battle.attack(close, 'roots');
    expect(battle.step(30, { ...close, playerMoving: true })).toContainEqual({ type: 'player-miss', skillKey: 'roots' });
    battle.attack(close, 'roots');
    expect(battle.step(700, close)).toContainEqual(expect.objectContaining({ type: 'player-effect', skillKey: 'roots' }));
    expect(battle.read().enemyMovementMultiplier).toBe(0);
    expect(battle.read().targetEffect?.kind).toBe('root');
    battle.step(3100, close);
    expect(battle.read().enemyMovementMultiplier).toBe(1);
    expect(battle.read().targetEffect).toBeUndefined();
  });

  it('preserves warning and shell timings and allows a learned interrupt', () => {
    const battle = fight('barbarian', ['interrupt']);
    expect(battle.step(1300, close)).toContainEqual(expect.objectContaining({ type: 'enemy-warn' }));
    battle.attack(close, 'interrupt');
    const interruption = battle.step(200, close);
    expect(interruption).toContainEqual({ type: 'enemy-cancelled' });
    expect(interruption).toContainEqual(expect.objectContaining({ type: 'enemy-interrupt', skillKey: 'interrupt' }));
    expect(battle.read().warning).toBeNull();
    const shell = createMillCombat(stats('barbarian'), { ...enemy, shell: { closedDamageMultiplier: 0.25, recoveryMs: 1800 } });
    shell.engage();
    shell.attack(close);
    expect(shell.step(500, close)).toContainEqual({ type: 'player-hit', skillKey: 'cleave', amount: 34 });
    expect(shell.step(1900, close)).toContainEqual(expect.objectContaining({ type: 'enemy-hit' }));
    expect(shell.read().shellOpen).toBe(true);
    shell.step(1800, close);
    expect(shell.read().shellOpen).toBe(false);
  });

  it('clears the warning when a control skill cancels the enemy cast', () => {
    const battle = fight('barbarian', ['control']);
    battle.step(1300, close);
    expect(battle.read().warning).not.toBeNull();
    battle.attack(close, 'control');
    expect(battle.step(200, close)).toContainEqual({ type: 'enemy-cancelled' });
    expect(battle.read()).toMatchObject({ warning: null, enemyMovementMultiplier: 0 });
  });

  it('calculates the lane from positions with Babylon-style accessors', () => {
    class Position {
      constructor(private readonly storedX: number, private readonly storedZ: number) {}
      get x() { return this.storedX; }
      get z() { return this.storedZ; }
    }
    const battle = createMillCombat(stats('druid'), { ...enemy, warningPlacement: 'lane', laneLength: 4 });
    battle.engage();
    battle.step(1300, { player: new Position(2, 3), enemy: new Position(2, 1) });
    expect(battle.read().warning).toMatchObject({ center: { x: 2, z: 1 }, lane: { forward: { x: 0, z: 1 }, length: 4 } });
  });

  it('retreats when a lethal attack would land exactly at the encounter deadline', () => {
    const build = stats('barbarian');
    const battle = createMillCombat({ ...build, basicDamage: 10_000 }, enemy);
    battle.engage();
    const outsideRange = { ...close, player: { x: 0, z: 4 } };
    const withinBasicRange = { ...close, player: { x: 0, z: 3 } };
    battle.step(MILL_COMBAT.limitMs - build.basicWindupMs, outsideRange);
    expect(battle.step(build.basicWindupMs, withinBasicRange)).toEqual([
      { type: 'basic-start', windupMs: build.basicWindupMs }, { type: 'retreated' },
    ]);
    expect(battle.read()).toMatchObject({ phase: 'retreated', elapsedMs: MILL_COMBAT.limitMs, enemyHp: enemy.enemyMaxHp });
  });

  it('gives strength, agility, dexterity, intelligence, vitality and luck different combat effects', () => {
    const baseline = stats('barbarian');
    const strength = stats('barbarian', [], { str: 16 });
    const agility = stats('barbarian', [], { agi: 16 });
    const vitality = stats('barbarian', [], { vit: 16 });
    const luck = stats('barbarian', [], { luk: 16 });
    expect(strength.skillDamage).toBeGreaterThan(baseline.skillDamage);
    expect(agility.basicIntervalMs).toBeLessThan(strength.basicIntervalMs);
    expect(vitality.maxHp).toBeGreaterThan(baseline.maxHp);
    expect(vitality.physicalReductionBp).toBeGreaterThan(baseline.physicalReductionBp!);
    expect(luck.basicDamage).toBeGreaterThan(baseline.basicDamage);
    const spell = stats('druid');
    expect(stats('druid', [], { int: 16 }).skillDamage).toBeGreaterThan(spell.skillDamage);
    expect(stats('druid', [], { dex: 16 }).windupMs).toBeLessThan(spell.windupMs);
    expect(stats('barbarian', [], {}, 9).maxHp).toBeGreaterThan(baseline.maxHp);
    const [heavy, swift] = [strength, agility].map(build => {
      const battle = createMillCombat(build, enemy);
      battle.engage();
      battle.attack(close);
      const hit = battle.step(1000, close).find(event => event.type === 'player-hit');
      return { amount: hit?.amount ?? 0, nextBasic: battle.read().basicRemainingMs };
    });
    expect(heavy.amount).toBeGreaterThan(swift.amount);
    expect(swift.nextBasic).toBeLessThan(heavy.nextBasic);
  });
});
