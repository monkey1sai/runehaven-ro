import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { Axis } from '@babylonjs/core/Maths/math.axis';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
// P1 preview pair uses the contact-checked candidates (11,256 triangles, 4.14 MB total).
import armorerUrl from '../../../assets_raw/world/harbor/pilot/shore-wardrobe-candidates/gate-armorer/gate-armorer.glb?url';
import workbenchUrl from '../../../assets_raw/world/harbor/pilot/shore-wardrobe-candidates/gate-armorer-workbench/sharpening-station.glb?url';
import ashUrl from '../../../assets_raw/world/harbor/pilot/riparian-ash/ferry-riparian-ash.glb?url';
import { harborAssets } from '../../data/world/harbor-assets';
import layout from '../../data/world/world-blockout.json';
import type { Footprint } from './meadow-exploration';
import type { GroundPoint } from './movement';
import { closestBlockoutRoad } from './world-blockout-navigation';

const studyPlaceholders = new Set(['Landmark_gate', 'Landmark_mill', 'Landmark_ferry', 'Road_harbor',
  'Road_Junction_0', 'Road_Junction_1']);
const harborScenery = ['Ground_Courtyard', 'Quay_Platform', 'Quay_Stonework', 'Gate_Lanterns', 'Harbor_Banners',
  'Quay_Supplies', 'Quay_Reeds', 'Harbor_Beacon', 'Harbor_Pier', 'Harbor_Sailboat', 'Harbor_Water', 'Harbor_Ripples'];
const harborRoads = ['Road_QuayStones', 'Road_CedarDeck', 'Road_MillTrack'];
const shoreScenery = [...harborRoads, 'Rail_Causeway', 'Causeway_Substructure', 'Shore_MillraceRipples',
  'Shore_RiverStones', 'Shore_Grasses'];
const tidalHeight = -0.41;
const courtyard = {
  id: 'courtyard', bounds: { minX: -5.7, maxX: 5.7, minZ: -3.7, maxZ: 4 }, anchor: { x: 0, z: 4 }, height: 0,
} as const;
const ferryPlatform = {
  id: 'ferry-loading', bounds: { minX: 8.48, maxX: 8.96, minZ: 59.38, maxZ: 64.35 },
  anchor: { x: 8.89, z: 60.28 }, height: 0.0145,
} as const;
const grainDelivery = { x: 17.2, z: 50.8 } as const;
const shadeTrees = [
  [-12.2, 2, 1.2], [13, -2, 0.82], [-16, 25, 1.12], [8.1, 24.3, 0.93], [10, 26.2, 0.73],
  [18, 31, 1.25], [20.1, 33.5, 0.85], [-10, 46, 1.18], [-12.5, 47.5, 0.76],
  [18.5, 50, 1.04], [17.4, 54.4, 0.79], [22.4, 64, 1.09], [-10.8, 69, 1.13], [23, 72, 0.83],
] as const;

type SourceLoader = (url: string, scene: Scene) => ReturnType<typeof ImportMeshAsync>;

function belongsTo(node: TransformNode, names: ReadonlySet<string>) {
  for (let current: typeof node.parent = node; current; current = current.parent) {
    if (names.has(current.name)) return true;
  }
  return false;
}

function footprint(meshes: AbstractMesh[], groupAt: (point: Vector3) => string | undefined, maxHeight = Infinity): Footprint[] {
  const groups = new Map<string, Footprint>();
  const world = Vector3.Zero();
  for (const mesh of meshes) {
    const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
    if (!positions) continue;
    const frame = mesh.computeWorldMatrix(true);
    for (let n = 0; n < positions.length; n += 3) {
      Vector3.TransformCoordinatesFromFloatsToRef(positions[n], positions[n + 1], positions[n + 2], frame, world);
      if (world.y > maxHeight) continue;
      const key = groupAt(world);
      if (!key) continue;
      const box = groups.get(key);
      if (box) {
        box.minX = Math.min(box.minX, world.x);
        box.maxX = Math.max(box.maxX, world.x);
        box.minZ = Math.min(box.minZ, world.z);
        box.maxZ = Math.max(box.maxZ, world.z);
      } else {
        groups.set(key, { minX: world.x, maxX: world.x, minZ: world.z, maxZ: world.z });
      }
    }
  }
  return [...groups.values()];
}

function separateSides(point: Vector3) {
  return point.x < 0 ? 'west' : 'east';
}

function meshesUnder(node: TransformNode) {
  return node instanceof AbstractMesh ? [node, ...node.getChildMeshes()] : node.getChildMeshes();
}

type HeightAt = (point: GroundPoint) => number | undefined;

function roadPigment(across: number) {
  const verge = across ** 3.5;
  return [1 - 0.49 * verge, 0.95 - 0.20 * verge, 0.83 - 0.24 * verge];
}

function roadUV(x: number, z: number) {
  return [x / 2.3, 1 - z / 2.7];
}

function softenRoadJoin(scene: Scene, mill: AbstractMesh, valley: AbstractMesh, heightAt: HeightAt) {
  const material = mill.material;
  const data = valley.getVerticesData(VertexBuffer.PositionKind);
  if (!(material instanceof PBRMaterial) || !data) return;
  const uvs: number[] = [];
  const colors: number[] = [];
  const point = Vector3.Zero();
  const localPoint = Vector3.Zero();
  const frame = valley.computeWorldMatrix(true);
  const local = frame.clone().invert();
  const vertices = Float32Array.from(data);
  const [junction, valleyTurn] = layout.sections.valley;
  for (let index = 0; index < vertices.length; index += 3) {
    Vector3.TransformCoordinatesFromFloatsToRef(vertices[index], vertices[index + 1], vertices[index + 2], frame, point);
    // The first continental row is angled toward the valley. Square it to the last mill row.
    if (Math.abs(point.z - junction[1]) < junction[2]) {
      const side = Math.sign(Math.round((point.x - junction[0]) / junction[2]));
      point.set(junction[0] + side * junction[2], junction[3], junction[1]);
      Vector3.TransformCoordinatesToRef(point, local, localPoint).toArray(vertices, index);
    }
    const road = closestBlockoutRoad(point);
    uvs.push(...roadUV(point.x, point.z));
    colors.push(...roadPigment(Math.min(1, road.gap / road.width)), 1);
  }
  valley.setVerticesData(VertexBuffer.PositionKind, vertices);
  valley.refreshBoundingInfo(false, false);
  valley.setVerticesData(VertexBuffer.UVKind, uvs);
  valley.setVerticesData(VertexBuffer.ColorKind, colors);
  valley.material = material;

  const positions: number[] = [], tints: number[] = [], texture: number[] = [], indices: number[] = [];
  const normals: number[] = [];
  for (let z = 19; z <= 96; z += 0.5) {
    const ascent = Math.max(0, (z - junction[1]) / (valleyTurn[1] - junction[1]));
    const center = z > junction[1] ? junction[0] + (valleyTurn[0] - junction[0]) * ascent
      : 12 * Math.max(0, Math.min(1, (z - 24) / 14));
    const width = z > junction[1] ? junction[2] + (valleyTurn[2] - junction[2]) * ascent
      : 2.2 + 1.3 * Math.max(0, Math.min(1, (z - 18) / 6));
    const grade = junction[3] + (valleyTurn[3] - junction[3]) * ascent;
    const fade = Math.min(1, (z - 19) / 2, (96 - z) / 4);
    for (const side of [-1, 1]) {
      const verge = 1.08 + 0.28 * Math.sin(z * 1.52 + side) + 0.22 * Math.sin(z * 0.47);
      for (const [offset, alpha] of [[-0.38, 0], [-0.08, 0.65], [0.26, 0.72], [verge, 0]]) {
        const x = center + side * (width + offset);
        const terrain = heightAt({ x, z });
        const outer = offset > 0.3;
        const base = outer ? (terrain ?? grade) + 0.05 : grade + 0.047;
        positions.push(x, base, z);
        texture.push(...roadUV(x, z));
        normals.push(0, 1, 0);
        const wet = outer && (terrain ?? grade) < tidalHeight;
        tints.push(...roadPigment(outer ? 1 : 0.97), wet ? 0 : alpha * fade);
      }
    }
    const row = positions.length / 3 - 8;
    if (!row) continue;
    for (const offset of [0, 1, 2, 4, 5, 6]) {
      const a = row + offset;
      indices.push(a, a - 8, a + 1, a + 1, a - 8, a - 7);
    }
  }
  const verge = new Mesh('Mill track gravel verge', scene);
  const meshData = new VertexData();
  Object.assign(meshData, { positions, normals, indices, uvs: texture, colors: tints });
  meshData.applyToMesh(verge);
  const shaded = material.clone('Mill track gravel fade');
  shaded.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  shaded.backFaceCulling = false;
  verge.material = shaded;
  verge.hasVertexAlpha = true;
  verge.isPickable = false;
  verge.receiveShadows = true;
}

function shoreSites(heightAt: HeightAt) {
  const sites: (GroundPoint & { dryDirection: GroundPoint })[] = [];
  function along(start: GroundPoint, direction: GroundPoint, length: number) {
    for (let step = 0.5; step < length; step += 0.5) {
      const point = { x: start.x + step * direction.x, z: start.z + step * direction.z };
      const before = { x: point.x - 0.5 * direction.x, z: point.z - 0.5 * direction.z };
      const wet = (heightAt(point) ?? Infinity) < tidalHeight;
      if (((heightAt(before) ?? Infinity) < tidalHeight) === wet) continue;
      const dry = wet ? -1 : 1;
      const road = closestBlockoutRoad(point);
      if (road.gap < road.width + 1.35) continue;
      sites.push({ ...point, dryDirection: { x: dry * direction.x, z: dry * direction.z } });
    }
  }
  for (let z = 3.3; z < 80; z += 1.2) along({ x: -18, z }, { x: 1, z: 0 }, 38);
  for (let x = -17.7; x < 20; x += 1.35) along({ x, z: -4 }, { x: 0, z: 1 }, 84);
  return sites;
}

function dryVerges(heightAt: HeightAt) {
  const sites: ReturnType<typeof shoreSites> = [];
  for (let z = 22; z < 73; z += 0.8) {
    for (const x of [7.3 + 0.49 * z - z % 2.7, 8.3 + 0.54 * z - z % 3.5]) {
      const road = closestBlockoutRoad({ x, z });
      if (road.gap < road.width + 1.6 || (heightAt({ x, z }) ?? -1) < tidalHeight + 0.25) continue;
      sites.push({ x, z, dryDirection: { x: 1, z: 0 } });
    }
  }
  return sites;
}

function tidalDressing(mesh: AbstractMesh, sites: ReturnType<typeof shoreSites>, heightAt: HeightAt, stone: boolean) {
  const data = mesh.getVerticesData(VertexBuffer.PositionKind);
  const indices = mesh.getIndices();
  if (!data || !indices || !sites.length) {
    mesh.setEnabled(false);
    return;
  }
  // Retain complete Blender blades and cobbles, including the vertices split at UV seams.
  const vertices = Array.from({ length: data.length / 3 }, (_, index) => index);
  const welds = new Map<string, number>();
  function root(index: number) {
    while (vertices[index] !== index) {
      vertices[index] = vertices[vertices[index]];
      index = vertices[index];
    }
    return index;
  }
  for (let index = 0; index < vertices.length; index++) {
    const key = [data[3 * index], data[3 * index + 1], data[3 * index + 2]].map(v => Math.round(v * 10000)).join(',');
    const previous = welds.get(key);
    if (previous !== undefined) vertices[index] = previous;
    else welds.set(key, index);
  }
  for (let index = 0; index < indices.length; index += 3) {
    const first = root(indices[index]);
    vertices[root(indices[index + 1])] = first;
    vertices[root(indices[index + 2])] = first;
  }
  const patches = new Map<number, number[]>();
  for (let index = 0; index < vertices.length; index++) {
    const key = root(index);
    const patch = patches.get(key) ?? [];
    patch.push(index);
    patches.set(key, patch);
  }
  const matrix = mesh.computeWorldMatrix(true);
  const local = matrix.clone().invert();
  const position = Vector3.Zero();
  const shifted = Float32Array.from(data);
  let placed = 0;
  for (const [index, patch] of [...patches.values()].entries()) {
    const seed = Math.sin((index + (stone ? 3 : 15)) * 91.57) * 48371;
    const site = sites[Math.floor((seed - Math.floor(seed)) * sites.length)];
    const { x: dx, z: dz } = site.dryDirection;
    const inset = stone ? 0.18 + 0.56 * Math.sin(index * 11.15) : 0.55 + 0.38 * Math.sin(index * 2.81);
    const spread = 0.62 * Math.cos(index * 5.26);
    const x = site.x + dx * inset - dz * spread;
    const z = site.z + dz * inset + dx * spread;
    const height = heightAt({ x, z });

    let centerX = 0, centerZ = 0, base = Infinity;
    for (const vertex of patch) {
      Vector3.TransformCoordinatesFromFloatsToRef(data[3 * vertex], data[3 * vertex + 1], data[3 * vertex + 2], matrix, position);
      centerX += position.x;
      centerZ += position.z;
      base = Math.min(base, position.y);
    }
    const onQuay = Math.abs(x) < 6.75 && z >= -4.72 && z < 4.72;
    const visible = !onQuay && height !== undefined && height > tidalHeight - (stone ? 0.35 : 0.07);
    const scale = stone ? 0.9 + 0.45 * (index % 4) : 1.05 + 0.22 * (index % 4);
    const bed = visible ? height - (stone ? 0.16 : 0.025) : -5;
    for (const vertex of patch) {
      Vector3.TransformCoordinatesFromFloatsToRef(data[3 * vertex], data[3 * vertex + 1], data[3 * vertex + 2], matrix, position);
      position.set(x + (position.x - centerX / patch.length) * scale, bed + (position.y - base) * scale,
        z + (position.z - centerZ / patch.length) * scale);
      Vector3.TransformCoordinatesToRef(position, local, position);
      position.toArray(shifted, 3 * vertex);
    }
    if (visible) placed++;
  }
  if (placed) {
    mesh.setVerticesData(VertexBuffer.PositionKind, shifted);
    mesh.refreshBoundingInfo(false, false);
  } else mesh.setEnabled(false);
  mesh.isPickable = false;
}

function tintTidalWater(water: AbstractMesh, heightAt: HeightAt) {
  const vertices = water.getVerticesData(VertexBuffer.PositionKind);
  const colors = water.getVerticesData(VertexBuffer.ColorKind);
  if (!vertices || !colors || colors.length !== 4 * vertices.length / 3) return;
  const matrix = water.computeWorldMatrix(true);
  const point = Vector3.Zero();
  const tint = Float32Array.from(colors);
  for (let vertex = 0; vertex < vertices.length / 3; vertex++) {
    Vector3.TransformCoordinatesFromFloatsToRef(vertices[3 * vertex], vertices[3 * vertex + 1], vertices[3 * vertex + 2], matrix, point);
    const depth = tidalHeight - (heightAt(point) ?? tidalHeight - 2);
    const shallows = 1 - Math.max(0, Math.min(1, depth / 0.9));
    tint[4 * vertex] *= 0.96 + 0.50 * shallows;
    tint[4 * vertex + 1] *= 0.94 + 0.26 * shallows;
    tint[4 * vertex + 2] *= 0.89 + 0.12 * shallows;
  }
  water.setVerticesData(VertexBuffer.ColorKind, tint);
}

export async function loadContinentPort(
  scene: Scene, studyMeshes: AbstractMesh[], heightAt: HeightAt,
  load: SourceLoader = ImportMeshAsync,
) {
  const [quay, route, landmarks, armorer, workbench, ash] = await Promise.all([
    load(harborAssets.stage.url, scene), load(harborAssets.road.url, scene), load(harborAssets.landmarks.url, scene),
    load(armorerUrl, scene), load(workbenchUrl, scene), load(ashUrl, scene),
  ]);
  function mount(name: string, result: typeof route, names?: string[]) {
    const nodes = [...result.transformNodes, ...result.meshes];
    const holder = new TransformNode(name, scene);
    holder.rotation.y = Math.PI;
    for (const node of nodes) if (!node.parent) node.parent = holder;
    const meshFamilies = (selected: string[]) => {
      const families = new Set(selected);
      return result.meshes.filter(mesh => mesh.getTotalVertices() > 0 && belongsTo(mesh, families));
    };
    const meshes = names ? meshFamilies(names) : result.meshes.filter(mesh => mesh.getTotalVertices() > 0);
    const visible = new Set(meshes);
    for (const mesh of result.meshes) if (mesh.getTotalVertices() && !visible.has(mesh)) mesh.setEnabled(false);
    return { holder, meshes, meshFamilies, node: (id: string) => nodes.find(node => node.name === id)! };
  }
  const harbor = mount('Blender harbor quay', quay, harborScenery);
  const causeway = mount('Blender harbor causeway', route, shoreScenery);
  const buildings = mount('Blender harbor landmarks', landmarks);
  const sharpen = armorer.animationGroups.find(clip => clip.name === 'Sharpen');
  if (!sharpen) throw new Error('The gate armorer is missing the Sharpen animation');
  for (const clip of armorer.animationGroups) clip.stop(true);
  const sharpeningBay = new TransformNode('Gate sharpening bay', scene);
  sharpeningBay.position.set(3.35, 0, 2.05);
  sharpeningBay.rotation.y = 0.24;
  const worker = mount('Gate armorer', armorer);
  const bench = mount('Gate armorer workbench', workbench);
  worker.holder.parent = bench.holder.parent = sharpeningBay;
  sharpen.start(true);
  const wheel = buildings.node('Mill_Wheel');
  if (!wheel) throw new Error('The harbor landmarks are missing the waterwheel pivot');

  for (const mesh of studyMeshes) if (belongsTo(mesh, studyPlaceholders)) mesh.setEnabled(false);
  const valley = studyMeshes.find(mesh => mesh.name === 'Road_valley');
  const millTrack = causeway.meshFamilies(['Road_MillTrack'])[0];
  if (valley && millTrack) softenRoadJoin(scene, millTrack, valley, heightAt);

  // Pull the native tidal material in around the cut in the continental terrain.
  const water = harbor.node('Harbor_Water');
  const basinLengthScale = 84 / 96.1;
  water.scaling.x *= 38 / 132;
  water.scaling.z *= basinLengthScale;
  water.computeWorldMatrix(true);
  water.setAbsolutePosition(new Vector3(1, 0, -4 + 24 * basinLengthScale));
  for (const surface of harbor.meshFamilies(['Harbor_Water'])) tintTidalWater(surface, heightAt);
  const tide = shoreSites(heightAt);
  const verges = dryVerges(heightAt);
  for (const stone of causeway.meshFamilies(['Shore_RiverStones'])) tidalDressing(stone, [...tide, ...verges], heightAt, true);
  for (const reed of causeway.meshFamilies(['Shore_Grasses'])) tidalDressing(reed, [...tide, ...verges, ...verges], heightAt, false);
  const cutter = harbor.node('Harbor_Sailboat');
  cutter.computeWorldMatrix(true);
  cutter.setAbsolutePosition(new Vector3(-8.9, 0, -1.25));

  const waterfront: AbstractMesh[] = [];
  const paintedShakes = new Map<PBRMaterial, PBRMaterial>();
  for (const store of [
    { name: 'Harbor net loft', x: -9.6, z: 1.5, yaw: 0.18, scale: new Vector3(1.23, 0.96, 1.25) },
    { name: 'Harbor grain store', x: 10.3, z: -0.9, yaw: -0.28, scale: new Vector3(1.03, 1.16, 0.86) },
  ]) {
    const building = new TransformNode(store.name, scene);
    const rotation = Matrix.RotationY(store.yaw);
    const anchor = new Vector3(3.01, 0, 38).multiply(store.scale);
    const grade = Math.max(-0.28, heightAt(store) ?? -0.23);
    const facade = buildings.node('Mill_HalfTimber').instantiateHierarchy(undefined, { doNotInstantiate: true });
    const roof = buildings.node('Mill_Shakes').instantiateHierarchy(undefined, { doNotInstantiate: true });
    for (const part of [facade, roof]) {
      if (!part) continue;
      part.computeWorldMatrix(true);
      part.setParent(building);
      const meshes = meshesUnder(part);
      if (part === roof && store.x > 0) for (const mesh of meshes) {
        const material = mesh.material;
        if (!(material instanceof PBRMaterial) || !material.name.endsWith('shakes')) continue;
        let rust = paintedShakes.get(material);
        if (!rust) {
          rust = material.clone('Red ochre warehouse roof');
          rust.albedoColor.set(0.47, 0.19, 0.11);
          paintedShakes.set(material, rust);
        }
        mesh.material = rust;
      }
      waterfront.push(...meshes);
    }
    building.scaling.copyFrom(store.scale);
    building.rotation.y = store.yaw;
    building.position.copyFrom(new Vector3(store.x, grade, store.z).subtract(Vector3.TransformCoordinates(anchor, rotation)));
  }

  const landing = harbor.node('Harbor_Pier').instantiateHierarchy(undefined, { doNotInstantiate: true });
  const ferryPier = landing ? meshesUnder(landing) : [];
  if (landing) {
    landing.name = 'Ferry loading pier';
    landing.computeWorldMatrix(true);
    landing.setAbsolutePosition(new Vector3(8.72, -0.04, 59.15));
  }
  const platforms = landing ? [courtyard, ferryPlatform] : [courtyard];

  const provisions = harbor.node('Quay_Supplies').instantiateHierarchy(undefined, { doNotInstantiate: true });
  const millYard: AbstractMesh[] = [];
  if (provisions) {
    const cargoYard = new TransformNode('Mill grain delivery', scene);
    const { x, z } = grainDelivery;
    const angle = Math.PI * 0.55;
    const scale = new Vector3(0.76, 0.91, 0.9);
    const pivot = new Vector3(0, 0, 4.65).multiply(scale);
    provisions.computeWorldMatrix(true);
    provisions.setParent(cargoYard);
    cargoYard.scaling.copyFrom(scale);
    cargoYard.rotation.y = angle;
    cargoYard.position.copyFrom(new Vector3(x, heightAt({ x, z }) ?? 0, z)
      .subtract(Vector3.TransformCoordinates(pivot, Matrix.RotationY(angle))));
    millYard.push(...meshesUnder(provisions));
  }

  const footprints = [
    ...footprint(harbor.meshFamilies(['Quay_Stonework']), point =>
      `${separateSides(point)}-${point.z >= 4.05 ? 'gate wall' : 'side wall'}`),
    ...footprint(harbor.meshFamilies(['Quay_Supplies']), separateSides),
    ...footprint(harbor.meshFamilies(['Harbor_Beacon']), () => 'beacon'),
    ...footprint(harbor.meshFamilies(['Harbor_Pier']), () => 'pier'),
    ...footprint(causeway.meshFamilies(['Rail_Causeway']), separateSides),
    ...footprint(buildings.meshFamilies(['Gate_Stonework']), separateSides, 3.25),
    ...footprint(buildings.meshFamilies(['Mill_HalfTimber']), () => 'mill', 2.75),
    ...footprint(buildings.meshFamilies(['Mill_Paddles']), () => 'wheel'),
    ...footprint(buildings.meshFamilies(['Ferry_Waymark']), point => point.x < 12 ? 'piles' : 'waymark'),
    ...footprint(waterfront, separateSides, 2.65),
    ...footprint(ferryPier, point => point.y > 0.2
      ? `${point.x < 8.72 ? 'west' : 'east'} ${Math.round((point.z - 59.55) / 1.61)}` : undefined),
    ...footprint(bench.meshes, () => 'armorer workbench'),
    ...footprint(worker.meshes, () => 'armorer', 1.3),
    ...footprint(millYard, point => point.z < grainDelivery.z ? 'mill grain' : 'mill casks'),
  ];
  const trees: AbstractMesh[] = [], treeTrunks: AbstractMesh[] = [];
  const treeParts = new Map<AbstractMesh, AbstractMesh[]>();
  const grove = mount('Riparian ash source', ash);
  let usedSource = false;
  for (const [x, z, scale] of shadeTrees) {
    const y = heightAt({ x, z });
    if (y === undefined || y < -0.32) continue;
    const tree = usedSource ? grove.holder.instantiateHierarchy(undefined, { doNotInstantiate: true }) : grove.holder;
    if (!tree) continue;
    tree.name = 'Harbor ash';
    tree.position.set(x, y - 0.04, z);
    tree.scaling.set(scale * (0.89 + 0.07 * Math.sin(z)), scale, scale);
    tree.rotation.y = Math.PI + x * 0.29;
    const meshes = meshesUnder(tree);
    for (const mesh of meshes) {
      treeParts.set(mesh, meshes);
      mesh.isPickable = mesh.name.endsWith('Ash_Trunk_and_Branches');
      if (mesh.isPickable) treeTrunks.push(mesh);
    }
    trees.push(...meshes);
    usedSource = true;
    footprints.push({ minX: x - 0.28 * scale, maxX: x + 0.28 * scale, minZ: z - 0.28 * scale, maxZ: z + 0.28 * scale });
  }
  if (!usedSource) grove.holder.setEnabled(false);

  const ground = [...harbor.meshFamilies(['Ground_Courtyard']), ...causeway.meshFamilies(harborRoads), ...ferryPier];
  const solids = [
    ...harbor.meshFamilies(['Quay_Stonework', 'Quay_Supplies', 'Harbor_Beacon', 'Harbor_Pier']),
    ...causeway.meshFamilies(['Rail_Causeway']),
    ...buildings.meshFamilies(['Gate_Stonework', 'Mill_HalfTimber', 'Mill_Shakes', 'Mill_Paddles', 'Ferry_Waymark']),
    ...waterfront, ...treeTrunks, ...millYard, ...bench.meshes, ...worker.meshes,
  ];
  for (const mesh of [...harbor.meshes, ...causeway.meshes, ...buildings.meshes, ...trees, ...millYard, ...worker.meshes, ...bench.meshes, ...ferryPier]) {
    mesh.receiveShadows = true;
  }
  return {
    ground, solids, footprints, platforms,
    cameraOccluders: [...solids, ...trees.filter(mesh => !mesh.isPickable)],
    treeParts,
    groundHeightAt: ({ x, z }: GroundPoint) => platforms.find(({ bounds }) =>
      x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ)?.height,
    update(seconds: number) {
      wheel.rotate(Axis.X, seconds * 0.52);
    },
  };
}
