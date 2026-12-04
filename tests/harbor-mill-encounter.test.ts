import { expect, it, vi } from 'vitest';
import { HARBOR_JOBS, type HarborCharacter } from '../src/scenes/harbor/character-profile';
import { createMillEncounter, type HarborBattleView } from '../src/scenes/harbor/mill-encounter';

function setup() {
  const world = {
    player: { x: 12, z: 42 }, enemy: { x: 12, z: 43 }, companion: { x: 11, z: 42 },
    panelOpen: () => false, walkTo: vi.fn(), cancelWalk: vi.fn(), rest: vi.fn(),
    resetEnemy: vi.fn(), chase: vi.fn(), animate: vi.fn(),
  };
  const encounter = createMillEncounter(world);
  let current: HarborBattleView;
  encounter.watchBattle(update => { current = update; });
  const read = () => current;
  const hero: HarborCharacter = { id: 'barbarian', job: 'barbarian', name: '墨', gear: 'primary', wins: 0, ringTier: 0, ringEquipped: false };
  encounter.setFighter(hero);
  return { world, encounter, read, hero };
}

it('keeps the winning ordinal and damage visible until the reward commits and the player returns', () => {
  const { encounter, read, hero } = setup();
  encounter.challenge();
  for (let tick = 0; tick < 2200 && encounter.phase === 'fighting'; tick++) {
    encounter.attack();
    encounter.tick(0.01);
  }
  expect(read()).toMatchObject({ phase: 'victory', expectedWins: 0, ownerId: 'barbarian', enemyHp: 0 });
  expect(read().lastSkillDamage).toBeGreaterThan(0);
  encounter.restartAtYard();
  expect(encounter.phase).toBe('victory');
  encounter.setFighter({ ...hero, wins: 1, ringTier: 1, ringEquipped: true });
  expect(read().expectedWins).toBe(0);
  encounter.restartAtYard();
  expect(read()).toMatchObject({ phase: 'ready', expectedWins: 1, playerHp: 2259, lastSkillDamage: 0 });
});

it('forgets an unfinished fight when its owning tab or character releases control', () => {
  const { encounter, world, read, hero } = setup();
  encounter.walkToMill();
  expect(world.walkTo).toHaveBeenCalledTimes(1);
  encounter.challenge();
  encounter.attack();
  encounter.tick(0.1);
  encounter.setFighter(null);
  encounter.tick(1);
  expect(read()).toMatchObject({ phase: 'ready', ownerId: null, expectedWins: 0, lastSkillDamage: 0 });
  encounter.setFighter(hero);
  expect(read()).toMatchObject({ phase: 'ready', playerHp: 2257, enemyHp: 610 });
});

it.each(HARBOR_JOBS)('lets a %s claim the first victory and reenter as the same equipped fighter', job => {
  const { encounter, world, read, hero } = setup();
  const fresh = { ...hero, id: job, job };
  encounter.setFighter(fresh);
  const firstHealth = read().maxHp;
  encounter.challenge();
  expect(read()).toMatchObject({ phase: 'fighting', job, ownerId: job, enemyHp: 610 });
  let firstHit = 0;
  for (let tick = 0; tick < 6000 && encounter.phase === 'fighting'; tick++) {
    encounter.attack();
    encounter.tick(0.01);
    if (!firstHit) firstHit = read().lastSkillDamage;
  }
  expect(read()).toMatchObject({ phase: 'victory', enemyHp: 0, expectedWins: 0 });
  expect(firstHit).toBeGreaterThan(0);
  expect(world.animate).toHaveBeenCalledWith({ type: 'victory' }, job);
  expect(read().lastPetDamage > 0).toBe(job === 'necromancer');
  encounter.setFighter(null);
  encounter.setFighter({ ...fresh, wins: 1, ringTier: 1, ringEquipped: true });
  expect(read()).toMatchObject({ phase: 'ready', ownerId: job, expectedWins: 1, enemyHp: 610 });
  expect(read().maxHp).toBeGreaterThan(firstHealth);
  encounter.challenge();
  encounter.attack();
  for (let tick = 0; tick < 200 && !read().lastSkillDamage; tick++) encounter.tick(0.01);
  expect(read().lastSkillDamage).toBeGreaterThan(firstHit);
});

it('rebuilds the next opponent and attacks when only the equipped ring tier changes', () => {
  const { encounter, read, hero } = setup();
  const before: HarborCharacter = { ...hero, wins: 3, ringTier: 1, ringEquipped: true };
  encounter.setFighter(before);
  encounter.setFighter({ ...before, ringTier: 2 });
  expect(read()).toMatchObject({ phase: 'ready', expectedWins: 3, maxHp: 2262, enemyHp: 610 });
  encounter.challenge();
  encounter.attack();
  for (let tick = 0; tick < 100 && !read().lastSkillDamage; tick++) encounter.tick(0.01);
  expect(read()).toMatchObject({ phase: 'fighting', lastSkillDamage: 138, enemyHp: 472 });
});
