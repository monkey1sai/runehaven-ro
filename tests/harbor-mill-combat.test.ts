import { describe, expect, it } from 'vitest';
import { MILL_ATTACKS } from '../src/data/world/mill-attacks';
import { HARBOR_JOBS } from '../src/scenes/harbor/character-profile';
import { createMillCombat, MILL_COMBAT, millCombatStats, type MillCombatPositions } from '../src/scenes/harbor/mill-combat';

const close: MillCombatPositions = { player: { x: 0, z: 2 }, enemy: { x: 0, z: 0 }, companion: { x: 1, z: 0 } };
const first = { wins: 0, ringTier: 0 as const, ringEquipped: false };

describe('the mill encounter', () => {
  it.each([
    { job: 'barbarian', key: 'cleave', hp: [2257, 2259], hit: [135, 137], pet: [0, 0], range: 3, windup: 480, cooldown: 3900 },
    { job: 'paladin', key: 'holyStrike', hp: [2233, 2234], hit: [166, 168], pet: [0, 0], range: 3, windup: 480, cooldown: 3900 },
    { job: 'assassin', key: 'pierce', hp: [2207, 2209], hit: [135, 137], pet: [0, 0], range: 3, windup: 480, cooldown: 3900 },
    { job: 'necromancer', key: 'boneSpear', hp: [2181, 2183], hit: [209, 213], pet: [52, 53], range: 8, windup: 920, cooldown: 5600 },
    { job: 'druid', key: 'wrath', hp: [2215, 2219], hit: [209, 213], pet: [0, 0], range: 8, windup: 920, cooldown: 5600 },
  ] as const)('applies $job’s slot-1 attack, level growth, and ring bonuses to combat', ({ job, key, hp, hit, pet, range, windup, cooldown }) => {
    expect(MILL_ATTACKS[job]).toMatchObject({ key, ranged: range === 8, pet: pet[0] > 0 });
    const initial = millCombatStats({ job, ...first });
    const leveled = millCombatStats({ job, wins: 1, ringTier: 1, ringEquipped: false });
    const equipped = millCombatStats({ job, wins: 1, ringTier: 1, ringEquipped: true });
    expect(initial).toMatchObject({ level: 1, maxHp: hp[0], skillDamage: hit[0], petDamage: pet[0], range, windupMs: windup, cooldownMs: cooldown });
    expect(leveled).toMatchObject({ level: 2, maxHp: hp[1], skillDamage: hit[0], petDamage: pet[0] });
    expect(equipped).toMatchObject({ level: 2, maxHp: hp[1], skillDamage: hit[1], petDamage: pet[1] });

    for (const [stats, damage] of [[leveled, hit[0]], [equipped, hit[1]]] as const) {
      const battle = createMillCombat(stats);
      const positions = { ...close, player: { x: 0, z: range } };
      battle.engage();
      expect(battle.attack({ ...positions, player: { x: 0, z: range + 0.01 } })).toEqual([]);
      expect(battle.attack(positions)).toEqual([{ type: 'player-start', windupMs: windup }]);
      expect(battle.step(windup - 1, positions)).toEqual([]);
      expect(battle.step(1, positions)).toEqual([{ type: 'player-hit', amount: damage }]);
      expect(battle.read()).toMatchObject({ enemyHp: MILL_COMBAT.enemyMaxHp - damage, cooldownMs: cooldown - windup });
    }
  });

  it.each([
    ['barbarian', 2262, 138], ['paladin', 2237, 170], ['assassin', 2211, 138],
    ['necromancer', 2185, 217], ['druid', 2220, 217],
  ] as const)('gives %s the second tier bonus only when worn at the same level', (job, maxHp, skillDamage) => {
    const firstTier = millCombatStats({ job, wins: 3, ringTier: 1, ringEquipped: true });
    const secondTier = millCombatStats({ job, wins: 3, ringTier: 2, ringEquipped: true });
    expect(secondTier).toMatchObject({ level: 3, maxHp, skillDamage });
    expect(secondTier.skillDamage).toBeGreaterThan(firstTier.skillDamage);
    const unworn = millCombatStats({ job, wins: 3, ringTier: 2, ringEquipped: false });
    expect(unworn).toEqual(millCombatStats({ job, wins: 3, ringTier: 1, ringEquipped: false }));
    expect(unworn.skillDamage).toBeLessThan(firstTier.skillDamage);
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

  it.each(HARBOR_JOBS)('settles each %s victory once, with a 3–5 cast opening fight', job => {
    const stats = millCombatStats({ job, ...first });
    const battle = createMillCombat(stats);
    const casts = [];
    let victories = 0;
    battle.engage();
    while (battle.read().phase === 'fighting') {
      battle.attack(close);
      const events = battle.step(stats.cooldownMs, close);
      casts.push(...events.filter(event => event.type === 'player-hit'));
      victories += events.filter(event => event.type === 'victory').length;
      if (!MILL_ATTACKS[job].pet) expect(events.some(event => event.type === 'pet-hit')).toBe(false);
    }
    const state = battle.read();
    expect(state.phase).toBe('victory');
    expect(victories).toBe(1);
    expect(state.playerHp).toBeGreaterThan(0);
    expect(state.enemyHp).toBe(0);
    expect(state.elapsedMs).toBeGreaterThanOrEqual(12_000);
    expect(state.elapsedMs).toBeLessThanOrEqual(25_000);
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
