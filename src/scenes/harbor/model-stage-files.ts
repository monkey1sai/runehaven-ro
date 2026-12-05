export interface StageTransform {
  position: [number, number, number];
  yaw: number;
  scale: number;
}

interface AssetPlacement extends StageTransform {
  asset: string;
}

export const ferryFoliage = {
  overlay: '04a87c02cefdfc0016f56f67c4688a15671a17bfe6976b297c3a5398ef2f610d',
  original: 'Lookdev_Riparian_Ash',
  trees: {
    name: 'ferry-riparian-ash.glb',
    sha: '0cf0243deedc30b762437545e3522864aaccb63cc6d862566bae45641938a85c',
    placements: [
      { position: [0.72, -0.05676, 62.8], yaw: Math.PI, scale: 0.86 },
      { position: [17.98, 0.14376, 65.65], yaw: 4.96159265, scale: 0.68 },
      { position: [-1.22, 0.00179, 69], yaw: 6.00159265, scale: 0.70 },
    ] satisfies StageTransform[],
  },
  scrub: {
    name: 'ferry-bank-scrub.glb',
    sha: 'a7910efa5b2976c119695d005b8badb0b90d79ad3cc2bce31c4b2978fc4c5331',
    placements: [{ position: [0, -0.1329097, 0], yaw: Math.PI, scale: 1 }] satisfies StageTransform[],
  },
  westScrub: {
    name: 'ferry-west-bank-scrub.glb',
    sha: '2f9f7d63db8be17ef5b976c16906dbb5f8ad3dfa9a8e565484f66e337f3b5b77',
    placements: [{ position: [0, -0.6324735, 0], yaw: Math.PI, scale: 1 }] satisfies StageTransform[],
  },
};

export const ferryFoliageModes = {
  original: { hiddenRoots: [], assets: [] },
  candidate: {
    hiddenRoots: [ferryFoliage.original],
    assets: [ferryFoliage.trees, ferryFoliage.scrub],
  },
  'low-west': {
    hiddenRoots: [ferryFoliage.original, 'Lookdev_Foothill_Copses'],
    assets: [ferryFoliage.trees, ferryFoliage.scrub, ferryFoliage.westScrub],
  },
};

const landmarkAssets = {
  Route_CityGate: 'city-gate.glb',
  Route_Mill: 'watermill.glb',
  Route_Ferry: 'ferry-landing.glb',
} as const;

export const stageLandmarkRoots = Object.keys(landmarkAssets) as (keyof typeof landmarkAssets)[];

export function readStageLandmarkLayout(text: string) {
  const { modules } = JSON.parse(text);
  if (!Array.isArray(modules) || modules.length !== stageLandmarkRoots.length) {
    throw new Error('地標配置須包含城門、磨坊與渡口三件模型');
  }
  return stageLandmarkRoots.map(root => {
    const match = modules.filter(entry => entry?.root === root);
    const item = match[0];
    if (match.length !== 1 || item.asset !== landmarkAssets[root]
        || !Array.isArray(item.babylon_world_anchor) || item.babylon_world_anchor.length !== 3
        || !item.babylon_world_anchor.every(Number.isFinite)
        || typeof item.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(item.sha256)) {
      throw new Error(`地標配置無效：${root}`);
    }
    const position = item.babylon_world_anchor as [number, number, number];
    return { root, asset: landmarkAssets[root], position, sha256: item.sha256 as string };
  });
}

export function readStageLayout(text: string): AssetPlacement[] {
  const { props } = JSON.parse(text);
  if (!Array.isArray(props) || props.length === 0) throw new Error('配置缺少 props');
  const names = new Set<string>();
  for (const prop of props) {
    if (!prop || typeof prop.asset !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(prop.asset)
        || names.has(prop.asset) || !Array.isArray(prop.position) || prop.position.length !== 3
        || !prop.position.every(Number.isFinite) || !Number.isFinite(prop.yaw)
        || !Number.isFinite(prop.scale) || prop.scale <= 0) {
      throw new Error('配置物件的名稱、座標、角度或比例無效');
    }
    names.add(prop.asset);
  }
  return props;
}

export async function readStageGlb(blob: Blob) {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const glb = new DataView(buffer);
  if (glb.byteLength < 20 || glb.getUint32(0, true) !== 0x46546c67
      || glb.getUint32(4, true) !== 2 || glb.getUint32(8, true) !== glb.byteLength
      || glb.getUint32(16, true) !== 0x4e4f534a
      || glb.getUint32(12, true) > glb.byteLength - 20) {
    throw new Error('需要已下載的 GLB 2.0 檔案');
  }
  const manifestText = new TextDecoder().decode(bytes.subarray(20, 20 + glb.getUint32(12, true)));
  const manifest = JSON.parse(manifestText, (key, value) => {
    if (key === 'uri' && (typeof value !== 'string' || !value.startsWith('data:'))) {
      throw new Error('模型的材質、貼圖和網格須內嵌');
    }
    return value;
  });
  const compressed = ['KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'KHR_texture_basisu'];
  if (compressed.some(name => manifest.extensionsUsed?.includes(name))) {
    throw new Error('試演使用不需外部解碼器的 GLB');
  }
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return { bytes, hash: Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('') };
}
