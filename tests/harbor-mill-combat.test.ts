import { describe, expect, it } from 'vitest';
import { HARBOR_JOBS } from '../src/scenes/harbor/character-profile';
import { createMillCombat, MILL_COMBAT, millCombatStats, type MillCombatPositions } from '../src/scenes/harbor/mill-combat';

const close: MillCombatPositions = { player: { x: 0, z: 2 }, enemy: { x: 0, z: 0 }, companion: { x: 1, z: 0 } };
const first = { wins: 0, ringEquipped: false };

describe('the mill encounter', () => {
  it('derives the slot-1 attack, ring bonuses and HP from existing class rules', () => {
    for (const job of HARBOR_JOBS) expect(millCombatStats({ job, ...first }).skillDamage).toBeGreaterThan(0);
    expect(millCombatStats({ job: 'barbarian', ...first })).toMatchObject({ level: 1, maxHp: 2257, skillDamage: 135, petDamage: 0, range: 3 });
    expect(millCombatStats({ job: 'barbarian', wins: 1, ringEquipped: true })).toMatchObject({ level: 2, maxHp: 2259, skillDamage: 137 });
    expect(millCombatStats({ job: 'necromancer', ...first })).toMatchObject({ level: 1, maxHp: 2181, skillDamage: 209, petDamage: 52, range: 8 });
    expect(millCombatStats({ job: 'necromancer', wins: 1, ringEquipped: true })).toMatchObject({ level: 2, maxHp: 2183, skillDamage: 213, petDamage: 53 });
  });

  it('rechecks range at impact, and enforces windup and cooldown', () => {
    const stats = millCombatStats({ job: 'barbarian', ...first });
    const battle = createMillCombat(stats);
    const far = { ...close, player: { x: 0, z: 4 } };
    expect(battle.attack(close)).toEqual([]);
    battle.engage();
    expect(battle.attack(far)).toEqual([]);
    expect(battle.attack(close)).toEqual([{ type: 'player-start', windupMs: stats.windupMs }]);
    expect(battle.step(stats.windupMs - 1, close)).toEqual([]);
    expect(battle.read().castMs).toBe(1);
    expect(battle.step(1, far)).toEqual([{ type: 'player-miss' }]);
    expect(battle.read().enemyHp).toBe(MILL_COMBAT.enemyMaxHp);
    expect(battle.attack(close)).toEqual([]);
    battle.step(stats.cooldownMs - stats.windupMs, far);
    expect(battle.attack(close)).toHaveLength(1);
    expect(battle.step(stats.windupMs, close)).toContainEqual({ type: 'player-hit', amount: stats.skillDamage });
  });

  it('locks the warning to the initial ground point and lets movement dodge the hit', () => {
    const stats = millCombatStats({ job: 'barbarian', ...first });
    const battle = createMillCombat(stats);
    battle.engage();
    class PlayerPosition {
      private _x = close.player.x;
      private _z = close.player.z;
      get x() { return this._x; }
      set x(value: number) { this._x = value; }
      get z() { return this._z; }
    }
    const positions = { ...close, player: new PlayerPosition() };
    const warning = battle.step(MILL_COMBAT.firstWarningMs, positions)[0];
    expect(warning).toEqual({ type: 'enemy-warn', center: close.player, radius: MILL_COMBAT.warningRadius, remainingMs: MILL_COMBAT.warningMs });
    positions.player.x += 2.2;
    expect(battle.read().warning?.center).toEqual(close.player);
    expect(battle.step(MILL_COMBAT.warningMs - 1, positions)).toEqual([]);
    expect(battle.read().warning?.remainingMs).toBe(1);
    expect(battle.step(1, positions)).toEqual([{ type: 'enemy-dodge' }]);
    expect(battle.read().playerHp).toBe(stats.maxHp);
  });

  it('credits skeleton strikes to its necromancer only when it reaches the target', () => {
    const stats = millCombatStats({ job: 'necromancer', ...first });
    const battle = createMillCombat(stats);
    battle.engage();
    battle.attack(close);
    const cast = battle.step(stats.windupMs, close);
    expect(cast).toEqual([{ type: 'player-hit', amount: stats.skillDamage }]);
    expect(battle.step(MILL_COMBAT.petDelayMs, close)).toContainEqual({ type: 'pet-hit', amount: stats.petDamage, ownerJob: 'necromancer' });

    const distantPet = createMillCombat(stats);
    distantPet.engage();
    distantPet.attack(close);
    distantPet.step(stats.windupMs, close);
    expect(distantPet.step(MILL_COMBAT.petDelayMs, { ...close, companion: { x: 10, z: 0 } })).toEqual([]);
  });

  it.each(['barbarian', 'necromancer'] as const)('settles each %s victory once, with a 3–5 cast opening fight', job => {
    const stats = millCombatStats({ job, ...first });
    const battle = createMillCombat(stats);
    const casts = [];
    battle.engage();
    while (battle.read().phase === 'fighting') {
      battle.attack(close);
      casts.push(...battle.step(stats.cooldownMs, close).filter(event => event.type === 'player-hit'));
    }
    const state = battle.read();
    expect(state.phase).toBe('victory');
    expect(state.playerHp).toBeGreaterThan(0);
    expect(state.enemyHp).toBe(0);
    expect(state.elapsedMs).toBeGreaterThanOrEqual(12_000);
    expect(casts.length).toBeGreaterThanOrEqual(3);
    expect(casts.length).toBeLessThanOrEqual(5);
    expect(casts[0]).toEqual({ type: 'player-hit', amount: stats.skillDamage });
    expect(battle.attack(close)).toEqual([]);
    expect(battle.step(5000, close)).toEqual([]);
  });

  it('blocks a simultaneous player kill when the locked enemy strike is lethal', () => {
    const initial = millCombatStats({ job: 'barbarian', ...first });
    const windupMs = MILL_COMBAT.firstWarningMs + MILL_COMBAT.warningMs;
    const battle = createMillCombat({ ...initial, maxHp: 360, skillDamage: 610, windupMs });
    battle.engage();
    battle.attack(close);
    expect(battle.step(windupMs, close).map(event => event.type)).toEqual(['enemy-warn', 'enemy-hit', 'defeat']);
    expect(battle.read().enemyHp).toBe(MILL_COMBAT.enemyMaxHp);
  });

  it('expires a distant fight and clears queued damage on retreat', () => {
    const stats = millCombatStats({ job: 'necromancer', ...first });
    const timedOut = createMillCombat(stats);
    timedOut.engage();
    const far = { ...close, player: { x: 0, z: 7 } };
    expect(timedOut.step(MILL_COMBAT.limitMs - stats.windupMs, far)).toEqual([]);
    expect(timedOut.attack(far)).toHaveLength(1);
    expect(timedOut.step(stats.windupMs, far)).toEqual([{ type: 'retreated' }]);
    expect(timedOut.read().enemyHp).toBe(MILL_COMBAT.enemyMaxHp);

    const escaped = createMillCombat(stats);
    escaped.engage();
    escaped.attack(close);
    expect(escaped.step(1, { ...close, player: { x: 0, z: 16 } })).toEqual([{ type: 'retreated' }]);
    expect(escaped.read()).toMatchObject({ phase: 'retreated', castMs: 0, enemyHp: MILL_COMBAT.enemyMaxHp });
    expect(escaped.step(stats.cooldownMs, close)).toEqual([]);
  });
});
