import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { installMillraceShallows } from './continent-millrace-art';
import meadowFacadeUrl from '../../../assets_raw/world/harbor/pilot/meadow-facades.glb?url';
import cliffReliefUrl from '../../../assets_raw/world/harbor/pilot/continent-cliff-relief.glb?url';
import frostspineBeaconUrl from '../../../assets_raw/world/harbor/pilot/frostspine-beacon-props.glb?url';
import ashlarColor from '../../data/world/building-materials/cut-ashlar.png?url';
import ashlarNormal from '../../data/world/building-materials/cut-ashlar-normal.png?url';
import limestoneColor from '../../data/world/building-materials/salt-limestone.png?url';
import limestoneNormal from '../../data/world/building-materials/salt-limestone-normal.png?url';
import plasterColor from '../../data/world/building-materials/chalk-limewash.png?url';
import plasterNormal from '../../data/world/building-materials/chalk-limewash-normal.png?url';
import roofColor from '../../data/world/building-materials/lapped-roof.png?url';
import roofNormal from '../../data/world/building-materials/lapped-roof-normal.png?url';
import woodColor from '../../data/world/building-materials/split-oak.png?url';
import woodNormal from '../../data/world/building-materials/split-oak-normal.png?url';
import rockColor from '../../data/world/cliff-materials/fractured-bedrock.png?url';
import rockNormal from '../../data/world/cliff-materials/fractured-bedrock-normal.png?url';
import snowColor from '../../data/world/cliff-materials/wind-packed-snow.png?url';
import snowNormal from '../../data/world/cliff-materials/wind-packed-snow-normal.png?url';

const maps = {
  ashlar: [ashlarColor, ashlarNormal, 0.66],
  limestone: [limestoneColor, limestoneNormal, 0.46],
  plaster: [plasterColor, plasterNormal, 0.46],
  roof: [roofColor, roofNormal, 0.65],
  timber: [woodColor, woodNormal, 0.67],
  bedrock: [rockColor, rockNormal, 0.79],
  packedSnow: [snowColor, snowNormal, 0.49],
} as const;

type Finish = { surface: keyof typeof maps; tint: string; roughness: number };

const finishes = {
  coastalWall: { surface: 'ashlar', tint: '#f0eadf', roughness: 0.88 },
  marinePlinth: { surface: 'ashlar', tint: '#a8aeb2', roughness: 0.94 },
  ruinWall: { surface: 'ashlar', tint: '#83a298', roughness: 0.90 },
  violetStone: { surface: 'ashlar', tint: '#835f9f', roughness: 0.82 },
  dressedStone: { surface: 'limestone', tint: '#c8bdad', roughness: 0.86 },
  stoneWhite: { surface: 'limestone', tint: '#eee3cf', roughness: 0.84 },
  limewash: { surface: 'plaster', tint: '#fff8e7', roughness: 0.94 },
  darkBeam: { surface: 'timber', tint: '#997047', roughness: 0.78 },
  honeyBeam: { surface: 'timber', tint: '#e8be85', roughness: 0.77 },
  shutter: { surface: 'timber', tint: '#868f65', roughness: 0.79 },
  bluePaint: { surface: 'timber', tint: '#76abae', roughness: 0.84 },
  paintedShingles: { surface: 'timber', tint: '#7fadaa', roughness: 0.85 },
  shadedShingles: { surface: 'timber', tint: '#6d948e', roughness: 0.86 },
  ochreShingles: { surface: 'timber', tint: '#d99161', roughness: 0.89 },
  slate: { surface: 'roof', tint: '#577c80', roughness: 0.83 },
  mossSlates: { surface: 'roof', tint: '#929577', roughness: 0.91 },
  terracotta: { surface: 'roof', tint: '#be7758', roughness: 0.87 },
  frostBasalt: { surface: 'bedrock', tint: '#b6c6db', roughness: 0.91 },
  mineStrata: { surface: 'bedrock', tint: '#cbb9a9', roughness: 0.92 },
  snowRidge: { surface: 'packedSnow', tint: '#eaf2ff', roughness: 0.89 },
  snowTrail: { surface: 'packedSnow', tint: '#a6a49d', roughness: 0.96 },
  windScoured: { surface: 'bedrock', tint: '#c2c6c7', roughness: 0.94 },
  windbreak: { surface: 'ashlar', tint: '#929fac', roughness: 0.94 },
  smokedWood: { surface: 'timber', tint: '#725844', roughness: 0.92 },
} satisfies Record<string, Finish>;

type FinishKey = keyof typeof finishes;

const facadeFinishes: Readonly<Partial<Record<string, FinishKey>>> = {
  'Village oak': 'darkBeam', 'Village golden oak': 'honeyBeam', 'Village limewash': 'limewash',
  'Village cut stone': 'stoneWhite', 'Village green paint': 'shutter', 'Village blue paint': 'bluePaint',
  'Cliff frost relief': 'frostBasalt', 'Cliff wind shelf': 'snowRidge', 'Cliff mineral relief': 'mineStrata',
  'Windgap dark stone': 'windbreak', 'Windgap snow coping': 'snowRidge',
  'Windgap weathered oak': 'smokedWood', 'Windgap split sapwood': 'honeyBeam',
};

function villagePart(mesh: AbstractMesh) {
  for (let node: typeof mesh.parent = mesh; node; node = node.parent) {
    if (node.name === 'Landmark_meadow') return true;
  }
  return false;
}

function chooseFinish(mesh: AbstractMesh, materialName: string): FinishKey | undefined {
  const name = mesh.name;
  if (/^(Meadow facade|Cliff relief|Windgap )/.test(name)) return facadeFinishes[materialName];
  if (/^DetailWorld_(ridge-beacon|wind-shelter) approach path/.test(name)) return 'snowTrail';
  if (/^DecorationWorld_(Wind-scoured rock outcrops|Snow road cairns)/.test(name)) return 'windScoured';
  if (/^(DecorationWorld_Stacked beacon windbreak|SolidWorld_(Snow shelter side wall|Windbreak back|Dry stone beacon base))/.test(name)) return 'windbreak';
  if (materialName === 'Wind-packed roof snow') return 'snowRidge';
  if (name.startsWith('Basalt peak foot')) return 'frostBasalt';
  if (name.startsWith('Mine fault wall')) return 'mineStrata';
  if (name.startsWith('Broken snow ridge')) return 'snowRidge';
  if (name.startsWith('Gabled roof')) {
    if (materialName === 'Burnt clay roof' && villagePart(mesh)) {
      mesh.computeWorldMatrix(true);
      const { x, z } = mesh.getBoundingInfo().boundingBox.centerWorld;
      if (z < 280 && x < -222) return 'slate';
      if (z > 315 && x < -222) return 'mossSlates';
    }
    if (materialName === 'Burnt clay roof') return 'terracotta';
    if (materialName === 'Verdigris-blue shakes') return 'slate';
  }
  if (name.startsWith('Shuttered window')) return 'shutter';
  if (/^(Stone house|Masonry chimney|Stone tower|Harbor curtain wall|Raised gate passage|Layered ruin moulding)/.test(name)) {
    return 'coastalWall';
  }
  if (name.startsWith('Mossed watch ruin')) return 'ruinWall';
  if (materialName === 'Sanctuary dark stone') return 'violetStone';
  if (name.startsWith('Mill_HalfTimber') && materialName === 'Slate grey joints') return 'marinePlinth';
  if (materialName === 'Warm white limewash') return 'limewash';
  if (/^(Cream-cut limestone|Pale coping)$/.test(materialName)) return 'stoneWhite';
  if (/^(Harbor roan ashlar|Limestone block [1-4]|Salt-stained coastal schist)$/.test(materialName)) return 'dressedStone';
  if (materialName === 'Tarred oak framing') return 'darkBeam';
  if (materialName === 'Honey cedar') return 'honeyBeam';
  if (materialName === 'Red ochre warehouse roof') return 'ochreShingles';
  if (materialName === 'Verdigris-blue shakes') return 'paintedShingles';
  if (materialName === 'Deep green shakes') return 'shadedShingles';
  return undefined;
}

function projectMissingUvs(mesh: AbstractMesh, finish: FinishKey) {
  const position = mesh.getVerticesData(VertexBuffer.PositionKind);
  const normals = mesh.getVerticesData(VertexBuffer.NormalKind);
  if (!position || !normals) return false;
  const uv = new Float32Array(position.length * 2 / 3);
  const roof = mesh.name.startsWith('Gabled roof');
  const cliff = (finish === 'frostBasalt' || finish === 'mineStrata' || finish === 'snowRidge') && !mesh.name.startsWith('Windgap ');
  for (let i = 0, t = 0; i < position.length; i += 3, t += 2) {
    const [x, y, z] = [position[i], position[i + 1], position[i + 2]];
    const [nx, ny, nz] = [Math.abs(normals[i]), Math.abs(normals[i + 1]), Math.abs(normals[i + 2])];
    if (finish === 'snowTrail') {
      uv[t] = x / 3.3;
      uv[t + 1] = z / 3.3;
    } else if (cliff) {
      // The glTF flat-face normals keep each rocky face on one projection.
      const lateral = Math.hypot(nx, nz);
      uv[t] = lateral > 0.01 ? (x * normals[i + 2] - z * normals[i]) / (lateral * 33) : x / 33;
      uv[t + 1] = lateral > 0.01 ? -y / 27 : z / 27;
    } else if (roof && nx > 0.20) {
      uv[t] = z / 1.75;
      uv[t + 1] = -y / 0.82;
    } else if (ny > nx && ny > nz) {
      uv[t] = x / 1.6;
      uv[t + 1] = z / 1.25;
    } else {
      uv[t] = (nx > nz ? z : x) / 1.6;
      uv[t + 1] = -y / 1.25;
    }
  }
  mesh.setVerticesData(VertexBuffer.UVKind, uv);
  return true;
}

export async function installContinentBuildingArt(scene: Scene, load: typeof ImportMeshAsync = ImportMeshAsync): Promise<void> {
  installMillraceShallows(scene);
  async function mount(url: string, name: string) {
    const { meshes } = await load(url, scene);
    const holder = new TransformNode(name, scene);
    holder.rotation.y = Math.PI;
    for (const mesh of meshes) {
      if (!mesh.parent) mesh.parent = holder;
      mesh.isPickable = false;
      mesh.receiveShadows = true;
    }
  }
  await Promise.all([
    scene.getTransformNodeByName('Landmark_watch') && mount(cliffReliefUrl, 'Blender cliff and snow shelves'),
    scene.getTransformNodeByName('Landmark_meadow') && mount(meadowFacadeUrl, 'Blender Meadow village facades'),
    scene.getTransformNodeByName('WorldSite_ridge-beacon') && mount(frostspineBeaconUrl, 'Blender Frostspine lookout supplies'),
  ]);
  if (scene.getTransformNodeByName('Landmark_meadow')) {
    for (const mesh of scene.meshes) {
      if (/^(Shuttered window|Projecting window sill)/.test(mesh.name) && villagePart(mesh)) mesh.setEnabled(false);
    }
  }
  const textures = new Map<Finish['surface'], [Texture, Texture]>();
  const materials = new Map<FinishKey, PBRMaterial>();
  const readies: Promise<void>[] = [];

  const loadMap = (url: string, data: boolean) => {
    let onReady: () => void;
    let onError: (error: Error) => void;
    readies.push(new Promise((resolve, reject) => { onReady = resolve; onError = reject; }));
    const map = new Texture(url, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE,
      () => onReady(), () => onError(new Error(`Building material failed to load at ${url}`)));
    map.gammaSpace = !data;
    map.anisotropicFilteringLevel = 4;
    return map;
  };

  for (const mesh of scene.meshes) {
    if (!mesh.isEnabled() || !(mesh.material instanceof PBRMaterial)) continue;
    const finishName = chooseFinish(mesh, mesh.material.name);
    if (!finishName) continue;
    if (!mesh.isVerticesDataPresent(VertexBuffer.UVKind) && !projectMissingUvs(mesh, finishName)) continue;
    let finish = materials.get(finishName);
    if (!finish) {
      const settings = finishes[finishName];
      const [colorUrl, normalUrl, depth] = maps[settings.surface];
      let pair = textures.get(settings.surface);
      if (!pair) {
        pair = [loadMap(colorUrl, false), loadMap(normalUrl, true)];
        pair[1].level = depth;
        textures.set(settings.surface, pair);
      }
      finish = new PBRMaterial(`Architecture / ${finishName}`, scene);
      finish.albedoTexture = pair[0];
      finish.bumpTexture = pair[1];
      finish.albedoColor = Color3.FromHexString(settings.tint).toLinearSpace();
      finish.roughness = settings.roughness;
      finish.metallic = 0;
      finish.invertNormalMapY = !scene.useRightHandedSystem;
      materials.set(finishName, finish);
    }
    mesh.material = finish;
  }
  await Promise.all(readies);
}
