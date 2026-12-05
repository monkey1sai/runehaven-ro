import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/mesh.vertexData';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import ecologyUrl from '../../../assets_raw/world/harbor/pilot/continent-ecology/continent-ecology.glb?url';
import corridorUrl from '../../../assets_raw/world/harbor/pilot/continent-ecology/corridor-dressing.glb?url';
import meadowOakUrl from '../../../assets_raw/world/harbor/pilot/continent-ecology/meadow-hero-oak.glb?url';
import meadowUrl from '../../../assets_raw/world/harbor/pilot/continent-ecology/meadow-surface.png?url';
import litterUrl from '../../../assets_raw/world/harbor/pilot/continent-ecology/forest-litter.png?url';
import stoneUrl from '../../../assets_raw/world/harbor/pilot/continent-ecology/weathered-stone.png?url';
import discoveries from '../../data/world/continent-discoveries.json';
import ecology from '../../data/world/continent-ecology.json';
import terrain from '../../data/world/continent-surface.json';
import world from '../../data/world/world-blockout.json';
import { regionAt } from '../../ui/world-atlas';
import { corridorDressingSites } from './continent-corridor';
import type { ContinentSurface } from './continent-surface';
import type { GroundPoint } from './movement';
import { closestBlockoutRoad } from './world-blockout-navigation';

const regions = world.regions.map(region => ({
  ...region, polygon: terrain.regionPolygons[terrain.regions.indexOf(region.id)],
}));
const biomeAt = (point: GroundPoint) => regionAt(regions, point)?.id;
const grassTypes = ['Meadow_Grass', 'Bank_Sedge', 'Alpine_Fescue'];
const treeTypes = ['SM_Oak_01', 'SM_Oak_02', 'SM_Oak_03', 'Fir', 'Birch', 'Meadow_Hero_Oak'];
const meadowVillage = world.landmarks.find(landmark => landmark.id === 'meadow')!;
const understoryTypes = ['Meadow_Hedgerow', 'Forest_Understory', 'Ridge_Strata'];
const corridorTypes = ['Valley_Windfall', 'Mine_Spoil_Trestle', 'Ridge_Windcut'];
const understoryByBiome = {
  harbor: { type: 0, density: .39, spread: .81, height: .82 },
  grassland: { type: 0, density: .69, spread: 1.13, height: 1.02 },
  forest: { type: 1, density: .83, spread: 1.27, height: 1.29 },
  mine: { type: 2, density: .65, spread: 1.15, height: 1.03 },
  mountain: { type: 2, density: .79, spread: 1.47, height: 1.18 },
  sanctuary: { type: 2, density: .51, spread: 1.23, height: 1.09 },
} as const;
const terrainMaterialName = 'Land pigment across grass, rock and coast';
const farmPlots = ecology.farmPlots.map(([x, z, yaw, width, length]) => ({
  x, z, cos: Math.cos(yaw), sin: Math.sin(yaw), width: width / 2, length: length / 2,
}));

const distanceSquared = (a: GroundPoint, b: GroundPoint) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
const variation = (x: number, z: number, seed: number) => {
  const bits = Math.imul(x, 1597334677) ^ Math.imul(z, 3812015801) ^ Math.imul(seed, 2798796415);
  return ((Math.imul(bits ^ (bits >>> 16), 2246822519) ^ (bits >>> 13)) >>> 0) / 4294967296;
};

interface PlantPlacement extends GroundPoint {
  y: number;
  width: number;
  height: number;
  depth?: number;
  pitch?: number;
  roll?: number;
  yaw: number;
  type: number;
}

interface PlantFreeArea {
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

const treeSites: PlantPlacement[] = ecology.treeSites.map(([x, z, y, size, yaw, broadleaf], index) => ({
  x, z, y, yaw,
  type: broadleaf ? (variation(index, 3, 7) < .33 ? 4 : Math.floor(variation(index, 2, 2) * 3)) : 3,
  height: size / (broadleaf ? 4 : 7.5) * (.8 + variation(index, 2, 3) * .42),
  width: size / (broadleaf ? 4.8 : 8.8) * (.76 + variation(index, 2, 4) * .65),
  depth: size / (broadleaf ? 4.8 : 8.8) * (.78 + variation(index, 2, 5) * .58),
}));

export function canScatterContinentGrass(
  point: GroundPoint, surface: Pick<ContinentSurface, 'contains'>, platforms: readonly PlantFreeArea[] = [],
) {
  if (!surface.contains(point)) return false;
  if (platforms.some(({ bounds }) => point.x >= bounds.minX - 1.25 && point.x <= bounds.maxX + 1.25
    && point.z >= bounds.minZ - 1.25 && point.z <= bounds.maxZ + 1.25)) return false;
  const road = closestBlockoutRoad(point);
  if (road.gap <= road.width + 0.8) return false;
  if (discoveries.some(site => distanceSquared(point, site) < 2.8 ** 2)) return false;
  return !farmPlots.some(({ x, z, cos, sin, width, length }) => {
    const dx = point.x - x;
    const dz = point.z - z;
    return Math.abs(dx * cos + dz * sin) <= width + 0.7 && Math.abs(dz * cos - dx * sin) <= length + 0.7;
  });
}

function sampleGrass(center: GroundPoint, surface: ContinentSurface, mobile: boolean, platforms: readonly PlantFreeArea[]) {
  const radius = mobile ? 33 : 49;
  const spacing = mobile ? 2.7 : 2.2;
  const plants: PlantPlacement[] = [];
  for (let iz = Math.floor((center.z - radius) / spacing); iz <= (center.z + radius) / spacing; iz++) {
    for (let ix = Math.floor((center.x - radius) / spacing); ix <= (center.x + radius) / spacing; ix++) {
      const point = { x: (ix + variation(ix, iz, 1)) * spacing, z: (iz + variation(ix, iz, 2)) * spacing };
      if (distanceSquared(point, center) > radius ** 2) continue;
      const biome = biomeAt(point);
      const lush = biome === 'harbor' || biome === 'grassland';
      const forest = biome === 'forest';
      const patch = .5 + .28 * Math.sin(point.x / 4 - point.z / 6) + .22 * Math.sin(point.z / 9 + point.x / 11);
      if (variation(ix, iz, 4) > (lush ? .25 + patch * .65 : forest ? .23 + patch * .51 : .09 + patch * .16)) continue;
      if (!canScatterContinentGrass(point, surface, platforms)) continue;
      const y = surface.heightAt(point);
      if (y === undefined) continue;
      const bank = point.z < 85 && y < terrain.waterLevel + 1.8
        && ([{ x: point.x - 3, z: point.z }, { x: point.x + 3, z: point.z },
          { x: point.x, z: point.z + 3 }, { x: point.x, z: point.z - 3 }]
          .some(sample => (surface.heightAt(sample) ?? terrain.waterLevel) <= terrain.waterLevel + .2));
      const size = .4 + patch * .69 + variation(ix, iz, 5) * 1.08;
      plants.push({ ...point, y, width: size * (bank ? 1.03 : 1.3), height: size * (bank ? 1.65 : 1),
        yaw: variation(ix, iz, 6) * Math.PI * 2, type: bank || forest ? 1 : lush ? (patch < .34 ? 1 : 0) : 2 });
    }
  }
  return plants;
}

function sampleUnderstory(center: GroundPoint, surface: ContinentSurface, mobile: boolean, platforms: readonly PlantFreeArea[]) {
  const radius = mobile ? 175 : 235;
  const spacing = 12;
  const plants: PlantPlacement[] = [];
  for (let iz = Math.floor((center.z - radius) / spacing); iz <= (center.z + radius) / spacing; iz++) {
    for (let ix = Math.floor((center.x - radius) / spacing); ix <= (center.x + radius) / spacing; ix++) {
      const point = { x: (ix + variation(ix, iz, 12)) * spacing, z: (iz + variation(ix, iz, 13)) * spacing };
      if (distanceSquared(point, center) > radius ** 2 || (Math.abs(point.x) < 28 && point.z < 79)) continue;
      if (corridorDressingSites.some(site => distanceSquared(point, site) < 8 ** 2)) continue;
      const biome = biomeAt(point) as keyof typeof understoryByBiome | undefined;
      if (!biome) continue;
      const style = understoryByBiome[biome];
      const belt = .5 + .31 * Math.sin(point.z / 10 + Math.cos(point.x / 21) * 1.8)
        + .19 * Math.cos(point.x / 24 + point.z / 33);
      if (variation(ix, iz, 14) > belt * style.density || !canScatterContinentGrass(point, surface, platforms)) continue;
      const road = closestBlockoutRoad(point);
      const width = style.spread * (.62 + variation(ix, iz, 15) * .58);
      if (road.gap < road.width + width * 2.4 || discoveries.some(site => distanceSquared(point, site) < 9 ** 2)) continue;
      const y = surface.heightAt(point);
      if (y === undefined) continue;
      const slope = Math.max(
        Math.abs((surface.heightAt({ x: point.x + width, z: point.z }) ?? y) - y),
        Math.abs((surface.heightAt({ x: point.x - width, z: point.z }) ?? y) - y),
        Math.abs((surface.heightAt({ x: point.x, z: point.z + width }) ?? y) - y),
        Math.abs((surface.heightAt({ x: point.x, z: point.z - width }) ?? y) - y),
      );
      plants.push({ ...point, y: y - slope * .47 - .06, width, height: style.height * (.7 + variation(ix, iz, 16) * .84),
        depth: width * .88, yaw: .44 + belt * .75 + variation(ix, iz, 17) * 1.9, type: style.type });
    }
  }
  return plants;
}

function addTerrainPigment(mesh: Mesh, worldMatrix: Matrix) {
  const vertices = mesh.getVerticesData(VertexBuffer.PositionKind);
  const original = mesh.getVerticesData(VertexBuffer.ColorKind);
  if (!vertices || !original || original.length !== vertices.length / 3 * 4) return;
  const tint = Float32Array.from(original);
  const world = new Vector3();
  for (let i = 0, color = 0; i < vertices.length; i += 3, color += 4) {
    Vector3.TransformCoordinatesFromFloatsToRef(vertices[i], vertices[i + 1], vertices[i + 2], worldMatrix, world);
    const { x, y, z } = world;
    const biome = biomeAt({ x, z });
    const ridge = biome === 'mine' || biome === 'mountain' || biome === 'sanctuary';
    const bank = Math.max(0, Math.min(1, (y - terrain.waterLevel) / 6));
    const wind = ridge
      ? Math.sin(y / 2.6 + x / 20 + .5 * Math.cos(z / 21))
      : Math.sin(x / 16 + z / 11 + 1.3 * Math.cos(z / 29));
    const fleck = Math.cos(x / 46 - z / 18);
    const wash = bank * (wind * .11 + fleck * .07);
    tint[color] *= 1 + wash * (ridge ? .78 : 1.36);
    tint[color + 1] *= 1 + wash;
    tint[color + 2] *= 1 - wash * (biome === 'mountain' ? .55 : .36);
  }
  mesh.setVerticesData(VertexBuffer.ColorKind, tint);
}

function applyGroundTextures(scene: Scene, worldMeshes: AbstractMesh[]) {
  const surfaces = [
    { key: 'Meadow grass', url: meadowUrl, repeat: 8 },
    { key: 'Forest litter', url: litterUrl, repeat: 8 },
    { key: 'Weathered stone', url: stoneUrl, repeat: 6 },
  ];
  const materials = new Map<string, PBRMaterial>();
  for (const mesh of worldMeshes) {
    const source = mesh.material;
    if (!(mesh instanceof Mesh) || !mesh.name.startsWith('Study_Terrain')
        || !(source instanceof PBRMaterial) || source.name !== terrainMaterialName) continue;
    addTerrainPigment(mesh, mesh.computeWorldMatrix(true));
    const { x, z } = mesh.getBoundingInfo().boundingBox.centerWorld;
    const biome = biomeAt({ x, z });
    const definition = surfaces[biome === 'forest' ? 1 : biome === 'mine' || biome === 'mountain' || biome === 'sanctuary' ? 2 : 0];
    let material = materials.get(definition.key);
    if (!material) {
      material = source.clone(definition.key);
      if (!material) continue;
      const texture = new Texture(definition.url, scene, false, false);
      texture.uScale = texture.vScale = definition.repeat;
      texture.anisotropicFilteringLevel = 4;
      material.albedoTexture = texture;
      material.roughness = .93;
      material.metallic = 0;
      materials.set(definition.key, material);
    }
    mesh.material = material;
  }
}

function updateInstances(meshes: Mesh[][], plants: PlantPlacement[]) {
  const byType = meshes.map((_, type) => plants.filter(plant => plant.type === type));
  const position = new Vector3();
  const size = new Vector3();
  const rotation = new Quaternion();
  const matrix = new Matrix();
  for (const [type, parts] of meshes.entries()) {
    const points = byType[type];
    const buffer = new Float32Array(points.length * 16);
    points.forEach((point, index) => {
      position.set(point.x, point.y, point.z);
      size.set(point.width, point.height, point.depth ?? point.width);
      Quaternion.RotationYawPitchRollToRef(point.yaw, point.pitch ?? 0, point.roll ?? 0, rotation);
      Matrix.ComposeToRef(size, rotation, position, matrix);
      matrix.copyToArray(buffer, index * 16);
    });
    for (const mesh of parts) {
      mesh.setEnabled(points.length > 0);
      if (points.length) mesh.thinInstanceSetBuffer('matrix', buffer, 16);
    }
  }
}

function replaceBlockoutGroves(worldMeshes: AbstractMesh[], surface: ContinentSurface) {
  const replacements: PlantPlacement[] = [];
  for (const mesh of worldMeshes) {
    if (/^Layered canopy(?:\.|$)/.test(mesh.name)) {
      mesh.setEnabled(false);
    } else if (/^Tapered grove trunk(?:\.|$)/.test(mesh.name)) {
      mesh.computeWorldMatrix(true);
      const bounds = mesh.getBoundingInfo().boundingBox;
      const { x, z } = bounds.centerWorld;
      const y = surface.heightAt({ x, z }) ?? bounds.minimumWorld.y;
      const heightM = (bounds.maximumWorld.y - bounds.minimumWorld.y) / .62;
      const biome = biomeAt({ x, z });
      const conifer = biome === 'forest' || biome === 'mountain';
      const seed = variation(Math.floor(x), Math.floor(z), 24);
      replacements.push({ x, y: y - .1, z, type: conifer ? 3 : 4, yaw: seed * Math.PI * 2,
        width: heightM * (.83 + seed * .36) / (conifer ? 8.2 : 5),
        height: heightM * (.8 + seed * .36) / (conifer ? 7.5 : 4.15) });
      mesh.visibility = 0;
    }
  }
  return replacements;
}

export async function loadContinentEcology(
  scene: Scene, worldMeshes: AbstractMesh[], surface: ContinentSurface,
  { mobile, platforms = [] }: { mobile: boolean; platforms?: readonly PlantFreeArea[] },
) {
  const [imported, corridor, meadowOak] = await Promise.all([
    ImportMeshAsync(ecologyUrl, scene),
    ImportMeshAsync(corridorUrl, scene),
    ImportMeshAsync(meadowOakUrl, scene),
  ]);
  const importedMeshes = [...imported.meshes, ...corridor.meshes, ...meadowOak.meshes];
  const dynamicMeshes = importedMeshes.filter((mesh): mesh is Mesh => mesh instanceof Mesh && mesh.getTotalVertices() > 0);
  const variants = (names: string[]) => names.map(name => dynamicMeshes.filter(mesh =>
    mesh.name === name || mesh.name.startsWith(name + '_')));
  const trees = variants(treeTypes);
  const grass = variants(grassTypes);
  const understory = variants(understoryTypes);
  const corridorArt = variants(corridorTypes);
  if ([...trees, ...grass, ...understory, ...corridorArt].some(parts => parts.length === 0)) {
    for (const mesh of importedMeshes) mesh.dispose();
    throw new Error('Continent ecology kit is missing a Blender mesh variant');
  }
  for (const mesh of dynamicMeshes) {
    mesh.parent = null;
    mesh.position.setAll(0);
    mesh.rotationQuaternion = null;
    mesh.rotation.setAll(0);
    mesh.scaling.setAll(1);
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    mesh.setEnabled(false);
  }
  applyGroundTextures(scene, worldMeshes);
  for (const mesh of worldMeshes) {
    if (mesh.name.startsWith('DetailWorld_Vegetation_')) mesh.setEnabled(false);
  }
  const plantedTrees = [...treeSites, ...replaceBlockoutGroves(worldMeshes, surface)].map(plant =>
    treeTypes[plant.type] !== 'Fir' && distanceSquared(plant, meadowVillage) <= (meadowVillage.radius + 36) ** 2
      ? { ...plant, type: treeTypes.indexOf('Meadow_Hero_Oak') } : plant);
  updateInstances(corridorArt, corridorDressingSites.flatMap(({ x, z, yaw, type, scale }) => {
    const y = surface.heightAt({ x, z });
    if (y === undefined) return [];
    const rise = (dx: number, dz: number) => {
      const a = surface.heightAt({ x: x - dx, z: z - dz }) ?? y;
      const b = surface.heightAt({ x: x + dx, z: z + dz }) ?? y;
      return Math.atan2(b - a, 2 * Math.hypot(dx, dz));
    };
    const step = 2 * scale;
    const roll = rise(Math.cos(yaw) * step, -Math.sin(yaw) * step);
    const pitch = -rise(Math.sin(yaw) * step, Math.cos(yaw) * step);
    return [{ x, y: y - .21, z, width: scale, height: scale, yaw, type, pitch, roll }];
  }));
  let lastTreeCenter: GroundPoint | undefined;
  let lastGrassCenter: GroundPoint | undefined;

  return {
    dynamicMeshes,
    update(center: GroundPoint) {
      if (!lastTreeCenter || distanceSquared(lastTreeCenter, center) >= 25 ** 2) {
        lastTreeCenter = { ...center };
        const limit = mobile ? 145 : 270;
        const radius = mobile ? 210 : 360;
        const nearby = plantedTrees.map(plant => ({ plant, distance: distanceSquared(plant, center) }))
          .filter(({ distance }) => distance <= radius ** 2)
          .sort((a, b) => a.distance - b.distance);
        updateInstances(trees, nearby.slice(0, limit).map(({ plant }) => plant));
        updateInstances(understory, sampleUnderstory(center, surface, mobile, platforms)
          .sort((a, b) => distanceSquared(a, center) - distanceSquared(b, center)).slice(0, mobile ? 96 : 210));
      }
      if (!lastGrassCenter || distanceSquared(lastGrassCenter, center) >= 9 ** 2) {
        lastGrassCenter = { ...center };
        updateInstances(grass, sampleGrass(center, surface, mobile, platforms));
      }
    },
  };
}
