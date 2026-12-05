import sites from '../../data/world/continent-discoveries.json';
import type { GroundPoint } from './movement';

export const CONTINENT_DISCOVERIES = sites;
const knownIds = new Set(sites.map(site => site.id));
const storageKey = 'runehaven:p1-discoveries:v1';
const hintRadiusM = 66;
const bearings = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
type DiscoveryStorage = Pick<Storage, 'getItem' | 'setItem'>;
type Site = (typeof sites)[number];

function browserStorage() {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

function storedIds(storage: DiscoveryStorage | undefined): string[] {
  try {
    const value: unknown = JSON.parse(storage?.getItem(storageKey) ?? '[]');
    if (Array.isArray(value)) {
      return value.filter((id): id is string => typeof id === 'string' && knownIds.has(id));
    }
  } catch {
    // Discovery remains playable when browser storage is disabled or unreadable.
  }
  return [];
}

export function createContinentDiscoveries(storage: DiscoveryStorage | undefined = browserStorage()) {
  const discovered = new Set(storedIds(storage));
  return {
    get count() {
      return discovered.size;
    },
    has(id: string) {
      return discovered.has(id);
    },
    readAt(position: GroundPoint) {
      const site = sites.find(candidate =>
        Math.hypot(candidate.x - position.x, candidate.z - position.z) <= candidate.radiusM,
      );
      if (!site) return null;

      let newlyDiscovered = false;
      if (!discovered.has(site.id)) {
        for (const id of storedIds(storage)) discovered.add(id);
        if (!discovered.has(site.id)) {
          newlyDiscovered = true;
          discovered.add(site.id);
          try {
            storage?.setItem(storageKey, JSON.stringify([...discovered]));
          } catch {
            // The entry remains visible until the current play session ends.
          }
        }
      }
      return { site, newlyDiscovered, note: site.observation };
    },
    hintAt(position: GroundPoint) {
      let site: Site | undefined;
      let distanceM = hintRadiusM;
      for (const candidate of sites) {
        if (discovered.has(candidate.id)) continue;
        const distance = Math.hypot(candidate.x - position.x, candidate.z - position.z);
        if (distance <= distanceM) {
          site = candidate;
          distanceM = distance;
        }
      }
      if (!site) return null;

      const heading = Math.atan2(site.x - position.x, site.z - position.z);
      const bearing = (Math.round(heading * 4 / Math.PI) + bearings.length) % bearings.length;
      return { site, direction: bearings[bearing], distanceM: Math.round(distanceM) };
    },
  };
}
