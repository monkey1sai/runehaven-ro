import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import fieldArtUrl from '../../../assets_raw/world/harbor/field-art/continent-field-art.glb?url';
import worldLayout from '../../data/world/world-blockout.json';
import { clearRoadOverburden } from './continent-road-cut';

const supersededFieldArt = new Set([
  'DetailWorld_Cultivated terraces_-1_1',
  'DetailWorld_Cultivated terraces_-2_1',
  'DetailWorld_Cultivated terraces_-2_2',
  'DetailWorld_Cultivated terraces_-3_2',
  'DetailWorld_Cultivated terraces_-5_3',
]);

const dressedRoads = ['mine', 'dock', 'ridge'] as const;
const roadConnections = [
  { name: 'Road_Junction_2', road: 'mine', atStart: true },
  { name: 'Road_Junction_3', road: 'dock', atStart: false },
  { name: 'Road_Junction_4', road: 'ridge', atStart: false },
] as const;

function dressRoadConnection(mesh: Mesh, road: (typeof dressedRoads)[number], atStart: boolean,
  finish: PBRMaterial): void {
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
  if (!positions) return;
  const points = worldLayout.sections[road];
  const [x, z] = points[atStart ? 0 : points.length - 1];
  const beside = points[atStart ? 1 : points.length - 2];
  const direction = atStart ? 1 : -1;
  const headingLength = Math.hypot(beside[0] - x, beside[1] - z);
  const dx = direction * (beside[0] - x) / headingLength;
  const dz = direction * (beside[1] - z) / headingLength;
  const distance = atStart ? 0 : points.slice(1).reduce((total, point, i) =>
    total + Math.hypot(point[0] - points[i][0], point[1] - points[i][1]), 0);
  const uv = new Float32Array(positions.length / 3 * 2);
  for (let i = 0; i < positions.length; i += 3) {
    const localX = positions[i] - x;
    const localZ = -positions[i + 2] - z;
    uv.set([.5 + (dx * localZ - dz * localX) / 26,
      (distance + dx * localX + dz * localZ) / 6], i / 3 * 2);
  }
  mesh.setVerticesData(VertexBuffer.UVKind, uv);
  mesh.material = finish;
}

function dressRoad(road: (typeof dressedRoads)[number], mesh: Mesh, finish: PBRMaterial): void {
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
  if (!positions) return;
  const points = worldLayout.sections[road];
  // Match the three authored vertices at each turn. The glTF export can reorder
  // them and Blender +Y becomes local glTF −Z before the hold node's world rotation.
  let distance = 0;
  const anchors = points.flatMap(([x, z, halfWidth], i) => {
    const before = points[Math.max(i - 1, 0)];
    const after = points[Math.min(i + 1, points.length - 1)];
    const dx = after[0] - before[0];
    const dz = after[1] - before[1];
    const headingLength = Math.hypot(dx, dz);
    if (i > 0) distance += Math.hypot(x - before[0], z - before[1]);
    return [-1, 0, 1].map(side => ({
      x: x - side * halfWidth * dz / headingLength,
      z: z + side * halfWidth * dx / headingLength,
      u: .5 + side * halfWidth / 26,
      v: distance / 6,
    }));
  });
  const uv = new Float32Array(positions.length / 3 * 2);
  const frostColors = road === 'dock' ? new Float32Array(positions.length / 3 * 4) : undefined;
  const existingColors = frostColors ? mesh.getVerticesData(VertexBuffer.ColorKind) : undefined;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    const z = -positions[i + 2];
    const anchor = anchors.reduce((best, sample) =>
      Math.hypot(x - sample.x, z - sample.z) < Math.hypot(x - best.x, z - best.z) ? sample : best);
    const vertex = i / 3;
    uv.set([anchor.u, anchor.v], vertex * 2);
    if (frostColors) {
      // The same cart road climbs from the shipyard into the mountain snow line.
      const frost = Math.max(0, Math.min(1, (positions[i + 1] - 91) / 55));
      const tone = existingColors?.[vertex * 4] ?? .93;
      frostColors.set([(.72 + .28 * frost) * tone, (.62 + .42 * frost) * tone,
        (.47 + .58 * frost) * tone, 1], vertex * 4);
    }
  }
  const tint = mesh.material instanceof PBRMaterial ? mesh.material.albedoColor : undefined;
  // Use the swatch material directly, one shared material per road. Keep the
  // original color under the mineral aggregate except where frost changes it.
  if (road === 'mine' && tint) finish.albedoColor.copyFrom(tint).scaleInPlace(1.06);
  else if (road === 'ridge') finish.albedoColor.set(.58, .51, .57);
  else finish.albedoColor.set(.67, .65, .65);
  mesh.setVerticesData(VertexBuffer.UVKind, uv);
  if (frostColors) mesh.setVerticesData(VertexBuffer.ColorKind, frostColors);
  mesh.material = finish;
}

export async function loadContinentFieldArt(
  scene: Scene, world: TransformNode, baseMeshes: readonly AbstractMesh[],
): Promise<AbstractMesh[]> {
  const { meshes } = await ImportMeshAsync(fieldArtUrl, scene);
  for (const mesh of meshes) {
    if (!mesh.parent) mesh.parent = world;
    mesh.isPickable = false;
    mesh.receiveShadows = true;
  }
  for (const mesh of baseMeshes) {
    if (supersededFieldArt.has(mesh.name)) mesh.setEnabled(false);
  }
  if (meshes.some(mesh => mesh.name === 'FieldArt_Fork_TimberAndStone')) {
    for (const mesh of baseMeshes) {
      if ((mesh.name === 'Signpost' || mesh.name === 'Waymark board') && mesh.parent?.name === 'Landmark_fork') {
        mesh.setEnabled(false);
      }
    }
  }
  for (const road of dressedRoads) {
    const swatch = meshes.find(mesh => mesh.name === `FieldArt_Surface_${road}`);
    const deck = baseMeshes.find(mesh => mesh.name === `Road_${road}`);
    swatch?.setEnabled(false);
    if (!(deck instanceof Mesh) || !(swatch?.material instanceof PBRMaterial)) continue;
    dressRoad(road, deck, swatch.material);
    if (road === 'ridge') clearRoadOverburden(deck, baseMeshes);
    for (const connection of roadConnections) {
      if (connection.road !== road) continue;
      const join = baseMeshes.find(mesh => mesh.name === connection.name);
      if (join instanceof Mesh) dressRoadConnection(join, road, connection.atStart, swatch.material);
    }
  }
  return meshes;
}
