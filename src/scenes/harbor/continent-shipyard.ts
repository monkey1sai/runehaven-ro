import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import shipyardUrl from '../../../assets_raw/world/harbor/pilot/continent-shipyard/shipyard.glb?url';

const replaced = /^(SolidWorld_(Shipwright (stocks|bent ribs)|Boat keel|Keel frame strake))\b/;

export async function loadContinentShipyard(
  scene: Scene, worldMeshes: AbstractMesh[], load: (url: string, scene: Scene) => ReturnType<typeof ImportMeshAsync> = ImportMeshAsync,
) {
  const result = await load(shipyardUrl, scene);
  const holder = new TransformNode('Bay repair yard', scene);
  holder.position.set(-95, 0, 73);
  holder.rotation.y = Math.PI;
  for (const node of [...result.meshes, ...result.transformNodes]) if (!node.parent) node.parent = holder;

  const meshes = result.meshes.filter(mesh => mesh.getTotalVertices() > 0);
  const solids = meshes.filter(mesh => mesh.name.startsWith('Shipyard_Hull_'));
  for (const mesh of meshes) {
    mesh.isPickable = solids.includes(mesh);
    mesh.receiveShadows = true;
  }
  for (const mesh of worldMeshes) if (replaced.test(mesh.name)) mesh.setEnabled(false);
  // Short sections follow the downhill rails without clearing the entire bank.
  const haulway = Array.from({ length: 17 }, (_, i) => {
    const x = -95 - 26 * (i + 0.5) / 17;
    const z = 73 - 68 * (i + 0.5) / 17;
    return { bounds: { minX: x - 1.7, maxX: x + 1.7, minZ: z - 2, maxZ: z + 2 } };
  });
  return { meshes, solids, haulway };
}
