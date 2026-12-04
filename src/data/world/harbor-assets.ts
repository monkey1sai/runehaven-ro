export interface HarborAsset {
  id: string;
  url: string;
  source: { workspace: string; version: string; blend: string; objects: readonly string[] };
  nodes: readonly string[];
}

// Each root and its descendants come from the corresponding object hierarchy in the master.
const courtyardObjects = [
  'Gate_Lanterns', 'Ground_Courtyard', 'Harbor_Banners', 'Harbor_Ripples', 'Harbor_Water',
  'Quay_Platform', 'Quay_Reeds', 'Quay_Stonework', 'Quay_Supplies',
  'Harbor_Beacon', 'Harbor_Headlands', 'Harbor_Pier', 'Harbor_Sailboat',
] as const;

function heroAsset(job: string): HarborAsset {
  return {
    id: 'harbor-hero-' + job, url: '/assets/world/harbor/heroes/' + job + '.glb',
    source: { workspace: 'agyGame', version: 'harbor-actors-v1', blend: 'assets_raw/world/harbor/heroes.blend', objects: ['COL_' + job] },
    nodes: ['Root_Hero', 'Grip_R', 'Grip_L', 'Gear_primary', 'Gear_alternate'],
  };
}

function creatureAsset(id: string, root: string): HarborAsset {
  return {
    id: 'harbor-' + id, url: '/assets/world/harbor/creatures/' + id + '.glb',
    source: { workspace: 'agyGame', version: 'harbor-actors-v1', blend: 'assets_raw/world/harbor/creatures.blend', objects: [root] },
    nodes: [root],
  };
}

export const harborHeroes = {
  barbarian: {
    ...heroAsset('barbarian'),
    url: '/assets/world/harbor/heroes/barbarian-tripo.glb',
    source: {
      workspace: 'agyGame', version: 'harbor-barbarian-tripo-v1',
      blend: 'assets_raw/world/harbor/pilot/barbarian/barbarian-game.blend', objects: ['Root_Hero'],
    },
  },
  paladin: heroAsset('paladin'), assassin: heroAsset('assassin'),
  necromancer: heroAsset('necromancer'), druid: heroAsset('druid'),
};
export const harborCreatures = { enemy: creatureAsset('enemy', 'Briarback'), minion: creatureAsset('minion', 'Skeleton_Minion') };

export const harborAssets = {
  stage: {
    id: 'harbor-courtyard',
    url: '/assets/world/harbor/stage.glb',
    source: { workspace: 'agyGame', version: 'harbor-v2', blend: 'assets_raw/world/harbor/stage.blend', objects: courtyardObjects },
    nodes: courtyardObjects,
  },
  traveler: {
    id: 'harbor-traveler',
    url: '/assets/world/harbor/traveler.glb',
    source: { workspace: 'agyGame', version: 'harbor-v2', blend: 'assets_raw/world/harbor/traveler.blend', objects: ['Traveler'] },
    nodes: ['Traveler'],
  },
  dummy: {
    id: 'harbor-training-dummy',
    url: '/assets/world/harbor/dummy.glb',
    source: {
      workspace: 'agyGame', version: 'harbor-v2', blend: 'assets_raw/world/harbor/dummy.blend', objects: ['COL_Runehaven_Dummy'],
    },
    nodes: ['ROOT_Dummy_Floor', 'PART_Target_Pivot', 'SM_Cloth_Target'],
  },
  sky: {
    id: 'harbor-sky', url: '/assets/world/harbor/sky.glb',
    source: { workspace: 'agyGame', version: 'harbor-route-v1', blend: 'assets_raw/world/harbor/sky.blend', objects: ['Harbor_Sky'] },
    nodes: ['Harbor_Sky'],
  },
  road: {
    id: 'harbor-causeway', url: '/assets/world/harbor/route-land.glb',
    source: { workspace: 'agyGame', version: 'harbor-route-v1', blend: 'assets_raw/world/harbor/route-land.blend', objects: ['Route_Land'] },
    nodes: ['Route_Land', 'Road_QuayStones', 'Road_CedarDeck', 'Road_MillTrack', 'Rail_Causeway', 'Tree_Blocker'],
  },
  landmarks: {
    id: 'harbor-road-landmarks', url: '/assets/world/harbor/route-landmarks.glb',
    source: { workspace: 'agyGame', version: 'harbor-route-v1', blend: 'assets_raw/world/harbor/route-landmarks.blend', objects: ['Route_CityGate', 'Route_Mill', 'Route_Ferry'] },
    nodes: ['Route_CityGate', 'Route_Mill', 'Mill_Wheel', 'Route_Ferry'],
  },
} as const satisfies Record<string, HarborAsset>;
