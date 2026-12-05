import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import tidalBanksUrl from '../../../assets_raw/world/harbor/tidal-banks/continent-tidal-banks.glb?url';

export async function loadContinentTidalBanks(scene: Scene) {
  const legacyStones = scene.meshes.filter(mesh => mesh.name.startsWith('Shore_RiverStones'));
  const { meshes } = await ImportMeshAsync(tidalBanksUrl, scene);
  const holder = new TransformNode('Blender harbor tidal banks', scene);
  holder.rotation.y = Math.PI;
  for (const mesh of meshes) {
    if (!mesh.parent) mesh.parent = holder;
    mesh.isPickable = false;
    mesh.receiveShadows = true;
  }
  for (const mesh of legacyStones) mesh.setEnabled(false);
  return { meshes, legacyStones };
}
