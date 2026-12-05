import { describe, expect, it } from 'vitest';
import world from '../src/data/world/world-blockout.json';
import { CONTINENT_DISCOVERIES, createContinentDiscoveries } from '../src/scenes/harbor/continent-discoveries';
import { createContinentSurface } from '../src/scenes/harbor/continent-surface';
import { closestBlockoutRoad } from '../src/scenes/harbor/world-blockout-navigation';

function memoryStorage(initial: string | null = null) {
  let value = initial;
  let writes = 0;
  return {
    getItem: () => value,
    setItem: (_key: string, next: string) => {
      value = next;
      writes++;
    },
    get writes() {
      return writes;
    },
  };
}

describe('continent discoveries', () => {
  const [harbor, field] = CONTINENT_DISCOVERIES;

  it('gives each region distinct environmental clues and observations', () => {
    expect(new Set(CONTINENT_DISCOVERIES.map(site => site.region))).toEqual(new Set(world.regions.map(region => region.id)));
    expect(new Set(CONTINENT_DISCOVERIES.map(site => site.id)).size).toBe(CONTINENT_DISCOVERIES.length);
    for (const site of CONTINENT_DISCOVERIES) {
      expect(site.clue).not.toBe(site.observation);
      const road = closestBlockoutRoad(site);
      expect(road.gap - road.width).toBeGreaterThan(site.radiusM);
    }
  });

  it('pairs each first discovery with a dry, walkable trail to a second site beyond the road', () => {
    const terrain = createContinentSurface();
    for (const region of world.regions) {
      const [local, remote, ...others] = CONTINENT_DISCOVERIES.filter(site => site.region === region.id);
      expect(others).toHaveLength(0);
      expect(local.trail).toBeUndefined();
      const trail = remote.trail!.map(([x, z]) => ({ x, z }));
      expect(trail[0]).toEqual({ x: local.x, z: local.z });
      expect(trail.at(-1)).toEqual({ x: remote.x, z: remote.z });
      const road = closestBlockoutRoad(remote);
      expect(road.gap - road.width).toBeGreaterThan(region.id === 'harbor' ? 75 : 200);
      for (const [index, point] of trail.entries()) {
        expect(terrain.contains(point), remote.id).toBe(true);
        if (index) expect(terrain.canMove(trail[index - 1], point), remote.id).toBe(true);
      }
    }
  });

  it('hints from the harbor gate, reveals at the site and retains the entry across reloads', () => {
    const storage = memoryStorage();
    const gate = world.landmarks.find(landmark => landmark.id === 'gate')!;
    const original = createContinentDiscoveries(storage);
    expect(original.hintAt(gate)).toEqual({ site: harbor, direction: '西北', distanceM: 29 });
    expect(original.readAt(gate)).toBeNull();
    expect(original.count).toBe(0);
    expect(original.readAt(harbor)).toEqual({ site: harbor, newlyDiscovered: true, note: harbor.observation });
    expect(original.readAt(harbor)?.newlyDiscovered).toBe(false);
    expect(original.hintAt(gate)).toBeNull();
    expect(storage.writes).toBe(1);

    const reopened = createContinentDiscoveries(storage);
    expect(reopened.has(harbor.id)).toBe(true);
    expect(reopened.count).toBe(1);
    expect(reopened.readAt(harbor)?.newlyDiscovered).toBe(false);
    expect(storage.writes).toBe(1);
  });

  it('retains both entries when the same origin has two active play tabs', () => {
    const storage = memoryStorage();
    const west = createContinentDiscoveries(storage);
    const east = createContinentDiscoveries(storage);
    west.readAt(harbor);
    east.readAt(field);

    const reopened = createContinentDiscoveries(storage);
    expect(reopened.count).toBe(2);
    expect(reopened.has(harbor.id)).toBe(true);
    expect(reopened.has(field.id)).toBe(true);
  });

  it('adds a remote discovery to the original version of a browser journal', () => {
    const storage = memoryStorage('["net-drying-rack","field-sluice"]');
    const discoveries = createContinentDiscoveries(storage);
    const remote = CONTINENT_DISCOVERIES.find(site => site.id === 'harbor-boat-yard')!;
    expect(discoveries.count).toBe(2);
    expect(discoveries.readAt(remote)?.newlyDiscovered).toBe(true);
    const reopened = createContinentDiscoveries(storage);
    expect(reopened.count).toBe(3);
    expect(reopened.has(harbor.id)).toBe(true);
    expect(reopened.has(field.id)).toBe(true);
    expect(reopened.has(remote.id)).toBe(true);
  });

  it('keeps discoveries playable if storage is malformed or rejects writes', () => {
    const discoveries = createContinentDiscoveries({
      getItem: () => '{',
      setItem: () => { throw new Error('unavailable'); },
    });
    expect(discoveries.count).toBe(0);
    expect(discoveries.readAt(harbor)?.newlyDiscovered).toBe(true);
    expect(discoveries.readAt(harbor)?.newlyDiscovered).toBe(false);
  });
});
