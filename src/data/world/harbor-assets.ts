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
] as const;

export const harborAssets = {
  stage: {
    id: 'harbor-courtyard',
    url: '/assets/world/harbor/stage.glb',
    source: { workspace: 'agyGame', version: 'harbor-v1', blend: 'assets_raw/world/harbor/stage.blend', objects: courtyardObjects },
    nodes: courtyardObjects,
  },
  traveler: {
    id: 'harbor-traveler',
    url: '/assets/world/harbor/traveler.glb',
    source: { workspace: 'agyGame', version: 'harbor-v1', blend: 'assets_raw/world/harbor/traveler.blend', objects: ['Traveler'] },
    nodes: ['Traveler'],
  },
  dummy: {
    id: 'harbor-training-dummy',
    url: '/assets/world/harbor/dummy.glb',
    source: {
      workspace: 'mmo-asset-pipeline', version: 'runehaven-training-dummy-v003/v001',
      blend: 'deliveries/runehaven-training-dummy-v003/v001/dummy.blend', objects: ['COL_Runehaven_Dummy'],
    },
    nodes: ['ROOT_Dummy_Floor', 'PART_Target_Pivot', 'SM_Cloth_Target'],
  },
} as const satisfies Record<string, HarborAsset>;
