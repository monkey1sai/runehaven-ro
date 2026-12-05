import { describe, expect, it } from 'vitest';
import { CONTINENT_CONTRACTS } from '../src/data/world/continent-contracts';
import { CONTINENT_ROADSIDE, MINE_RESCUE } from '../src/data/world/continent-roadside';
import { continentEncounters } from '../src/data/world/continent-encounters';
import { CONTINENT_DISCOVERIES } from '../src/scenes/harbor/continent-discoveries';
import { createContinentJournal, createRoadsideJournal, moveRescueWorker } from '../src/scenes/harbor/continent-journal';
import { createContinentNavigation } from '../src/scenes/harbor/continent-navigation';
import { createContinentSurface } from '../src/scenes/harbor/continent-surface';
import { closestBlockoutRoad } from '../src/scenes/harbor/world-blockout-navigation';

const harbor = CONTINENT_CONTRACTS[0];
const site = (id: string) => CONTINENT_DISCOVERIES.find(candidate => candidate.id === id)!;
const nowhere = { x: 0, z: -200 };

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  };
}

describe('P1 continent journal', () => {
  it.each(CONTINENT_CONTRACTS)('maps $label to its actual sites and distinct routes', contract => {
    expect(site(contract.start).region).toBe(contract.region);
    expect(site(contract.end).region).toBe(contract.region);
    for (const choice of contract.choices) expect(site(choice.waypoint)).toBeDefined();
    expect(contract.choices[0].waypoint).not.toBe(contract.choices[1].waypoint);

    const journal = createContinentJournal('barbarian', memoryStorage());
    expect(journal.update(contract, site(contract.end), 1)).toBe(false);
    expect(journal.update(contract, site(contract.start), 1)).toBe(true);
    expect(journal.update(contract, site(contract.start), 1, 0)).toBe(false);
    expect(journal.update(contract, site(contract.end), 1)).toBe(true);
    expect(journal.update(contract, site(contract.end), 1, 1)).toBe(false);
    expect(journal.update(contract, site(contract.start), 1, 1)).toBe(true);
  });

  it('requires a claimed win and a return visit, then remembers one choice per job', () => {
    const storage = memoryStorage();
    const journal = createContinentJournal('barbarian', storage);
    const start = site(harbor.start);
    const end = site(harbor.end);
    expect(journal.update(harbor, nowhere, 0)).toBe(false);
    expect(journal.update(harbor, start, 0)).toBe(true);
    expect(journal.update(harbor, end, 0)).toBe(false);
    expect(journal.stage(harbor)).toBe('accepted');
    expect(journal.update(harbor, end, 1)).toBe(true);
    expect(journal.update(harbor, start, 1, 0)).toBe(true);
    expect(journal.update(harbor, start, 1, 1)).toBe(false);
    expect(createContinentJournal('barbarian', storage).stage(harbor)).toBe('choice0');
    expect(createContinentJournal('paladin', storage).stage(harbor)).toBeUndefined();
  });

  it('continues through a temporary write failure without rolling back observed progress', () => {
    const storage = memoryStorage();
    let canWrite = true;
    const journal = createContinentJournal('barbarian', {
      getItem: storage.getItem,
      setItem(key, value) {
        if (!canWrite) throw new Error('blocked write');
        storage.setItem(key, value);
      },
    });
    expect(journal.update(harbor, site(harbor.start), 0)).toBe(true);
    canWrite = false;
    expect(journal.update(harbor, site(harbor.end), 1)).toBe(true);
    canWrite = true;
    expect(journal.update(harbor, site(harbor.start), 1, 1)).toBe(true);
    expect(createContinentJournal('barbarian', storage).stage(harbor)).toBe('choice1');
  });

  it('rejects malformed stages and keeps the choice already stored by another journal', () => {
    const storage = memoryStorage();
    storage.setItem('runehaven:p1-journal:v1:barbarian', '{"harbor":"constructor","bogus":"surveyed"}');
    const journal = createContinentJournal('barbarian', storage);
    const another = createContinentJournal('barbarian', storage);
    expect(journal.stage(harbor)).toBeUndefined();
    expect(journal.update(harbor, site(harbor.start), 0)).toBe(true);
    expect(journal.update(harbor, site(harbor.end), 1)).toBe(true);
    expect(another.update(harbor, site(harbor.start), 1, 0)).toBe(true);
    expect(journal.update(harbor, site(harbor.start), 1, 1)).toBe(false);
    expect(journal.stage(harbor)).toBe('choice0');
  });
});

describe('roadside events', () => {
  it('places four stops between village and forest and every marker within walking reach of a road', () => {
    const valley = CONTINENT_ROADSIDE.filter(({ start }) => start.x < -222 && start.z > 286 && start.z < 855);
    expect(valley).toHaveLength(4);
    for (const event of CONTINENT_ROADSIDE) {
      const road = closestBlockoutRoad(event.start);
      expect(road.gap, event.id).toBeLessThan(5);
      const [first, second] = event.choices;
      expect(Math.hypot(first.destination.x - second.destination.x, first.destination.z - second.destination.z)).toBeGreaterThan(16);
    }
  });

  it.each(CONTINENT_ROADSIDE.filter(event => event.id !== MINE_RESCUE.id))('requires going to the selected branch of $title before recording it', event => {
    const storage = memoryStorage();
    const road = createRoadsideJournal('barbarian', storage);
    const [track, avoid] = event.choices;
    expect(road.update(event, nowhere, 0)).toBe(false);
    expect(road.update(event, event.start, 0)).toBe(true);
    expect(road.update(event, avoid.destination)).toBe(false);
    expect(road.update(event, event.start, 1)).toBe(false);
    expect(road.update(event, track.destination)).toBe(true);
    expect(road.update(event, track.destination)).toBe(false);
    expect(createRoadsideJournal('barbarian', storage).at(event)).toEqual({ choice: 0, done: true });
    expect(createRoadsideJournal('paladin', storage).at(event)).toBeUndefined();
  });

  it('preserves the first chosen branch and completed stops when another tab writes', () => {
    const storage = memoryStorage();
    const oldTab = createRoadsideJournal('barbarian', storage);
    const otherTab = createRoadsideJournal('barbarian', storage);
    const [ferry, freight] = CONTINENT_ROADSIDE;
    expect(otherTab.update(ferry, ferry.start, 1)).toBe(true);
    expect(oldTab.update(ferry, ferry.start, 0)).toBe(false);
    expect(otherTab.update(ferry, ferry.choices[1].destination)).toBe(true);
    expect(oldTab.update(freight, freight.start, 0)).toBe(true);
    expect(createRoadsideJournal('barbarian', storage).at(ferry)).toEqual({ choice: 1, done: true });
  });
});

describe('north ridge mine rescue', () => {
  const event = CONTINENT_ROADSIDE.find(candidate => candidate.id === MINE_RESCUE.id)!;

  it('only closes the fight route after claiming the marked, unique mineral beetle victory', () => {
    const storage = memoryStorage();
    const journal = createRoadsideJournal('barbarian', storage);
    const quarry = continentEncounters.filter(enemy => enemy.id === MINE_RESCUE.quarryId);
    expect(quarry).toEqual([expect.objectContaining({ species: 'mineralBeetle',
      x: MINE_RESCUE.quarry.x, z: MINE_RESCUE.quarry.z })]);
    expect(journal.onEnemyClaimed(MINE_RESCUE.quarryId)).toBe(false);
    expect(journal.update(event, event.start, 0)).toBe(true);
    expect(journal.onEnemyClaimed('unrelated-mineral-beetle')).toBe(false);
    expect(journal.update(event, MINE_RESCUE.quarry)).toBe(false);
    expect(journal.onEnemyClaimed(MINE_RESCUE.quarryId)).toBe(true);
    expect(journal.onEnemyClaimed(MINE_RESCUE.quarryId)).toBe(false);
    expect(createRoadsideJournal('barbarian', storage).at(event)).toEqual({ choice: 0, done: true });
  });

  it('requires picking up the miner and getting both player and miner safely to the shelter', () => {
    const storage = memoryStorage();
    const journal = createRoadsideJournal('barbarian', storage);
    expect(journal.update(event, event.start, 1)).toBe(true);
    expect(journal.update(event, MINE_RESCUE.shelter, undefined, MINE_RESCUE.shelter)).toBe(false);
    expect(journal.update(event, MINE_RESCUE.worker)).toBe(true);
    expect(journal.onEnemyClaimed(MINE_RESCUE.quarryId)).toBe(false);
    expect(journal.update(event, MINE_RESCUE.shelter, undefined, MINE_RESCUE.worker)).toBe(false);
    expect(journal.update(event, MINE_RESCUE.worker, undefined, MINE_RESCUE.shelter)).toBe(false);
    const resumed = createRoadsideJournal('barbarian', storage);
    expect(resumed.at(event)).toEqual({ choice: 1, done: false, escort: true });
    expect(resumed.update(event, MINE_RESCUE.shelter, undefined, MINE_RESCUE.shelter)).toBe(true);
    expect(createRoadsideJournal('barbarian', storage).at(event)).toEqual({ choice: 1, done: true, escort: true });
  });

  it('keeps the follower on a valid route and stops when the player is too far away', () => {
    const worker = MINE_RESCUE.worker;
    const nearby = { x: worker.x + 8, z: worker.z };
    expect(moveRescueWorker(worker, nearby, 1, () => false)).toBe(worker);
    expect(moveRescueWorker(worker, nearby, 1, () => true)).toEqual({ x: worker.x + 4.4, z: worker.z });
    expect(moveRescueWorker(worker, MINE_RESCUE.shelter, 1, () => true)).toBe(worker);
  });

  it('actually walks the north ridge and brings the worker along without passing the quarry', () => {
    const nav = createContinentNavigation(createContinentSurface([]), []);
    const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
    let player: { x: number; z: number } = { x: -226, z: 718 };
    let worker: { x: number; z: number } = MINE_RESCUE.worker;
    function walk(to: typeof player, escort = false) {
      const route = nav.path(player, to);
      expect(route.length).toBeGreaterThan(0);
      for (let frame = 0; route.length && frame < 12_000; frame++) {
        player = nav.step(player, route, { x: 0, z: 0 }, 1 / 30);
        if (escort) worker = moveRescueWorker(worker, player, 1 / 30, nav.canTraverse);
      }
      expect(gap(player, to)).toBeLessThan(1);
    }
    walk(MINE_RESCUE.start);
    walk(MINE_RESCUE.worker);
    walk(MINE_RESCUE.shelter, true);
    expect(gap(worker, MINE_RESCUE.shelter)).toBeLessThan(8);
    expect(gap(worker, MINE_RESCUE.quarry)).toBeGreaterThan(100);
    walk(MINE_RESCUE.quarry);
  });
});
