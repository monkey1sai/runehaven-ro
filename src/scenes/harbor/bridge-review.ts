import { ImportMeshAsync, type ISceneLoaderAsyncResult } from '@babylonjs/core/Loading/sceneLoader';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import assembly from '../../../assets_raw/world/harbor/pilot/shore-quality/bridge-module/bridge-assembly.json';
import bridgeUrl from '../../../assets_raw/world/harbor/pilot/shore-quality/bridge-module/bridge.glb?url';

const belongs = (mesh: AbstractMesh, name: string) =>
  mesh.name === name || mesh.name.startsWith(name + '_primitive');

export async function mountBridgeReview(scene: Scene, road: ISceneLoaderAsyncResult, roadRoot: TransformNode) {
  const response = await fetch(bridgeUrl);
  if (!response.ok) throw new Error('讀取手繪木橋模組失敗');
  const bytes = new Uint8Array(await response.arrayBuffer());
  const checksum = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
    byte => byte.toString(16).padStart(2, '0')).join('');
  if (checksum !== assembly.sha256) throw new Error('木橋模組雜湊不符');
  const bridge = await ImportMeshAsync(bytes, scene, { pluginExtension: '.glb' });
  if (!bridge.transformNodes.some(node => node.name === assembly.root)) throw new Error('木橋模組缺少根節點');
  const placement = new TransformNode('bridge review placement', scene);
  placement.parent = roadRoot;
  const [x, y, z] = assembly.babylon_world_anchor;
  // The existing road wrapper turns the asset 180° to the harbor coordinate system.
  placement.position.set(-x, y, -z);
  for (const mesh of bridge.meshes.filter(mesh => !mesh.parent)) mesh.parent = placement;
  const shippedParts: TransformNode[] = [];
  const replacements: AbstractMesh[] = [];
  for (const name of assembly.replaces) {
    const old = [...road.transformNodes, ...road.meshes].find(node => node.name === name);
    const before = road.meshes.filter(mesh => mesh.getTotalVertices() && belongs(mesh, name));
    const after = bridge.meshes.filter(mesh => mesh.getTotalVertices() && belongs(mesh, name));
    if (!old || !before.length || before.length !== after.length) throw new Error('木橋部件缺漏：' + name);
    for (const a of before) {
      const b = after.find(mesh => mesh.name === a.name);
      if (!b || b.getTotalIndices() !== a.getTotalIndices()) throw new Error('木橋三角面數不符：' + a.name);
      a.computeWorldMatrix(true);
      b.computeWorldMatrix(true);
      const expected = a.getBoundingInfo().boundingBox;
      const actual = b.getBoundingInfo().boundingBox;
      if (Vector3.Distance(expected.minimumWorld, actual.minimumWorld) > .005
        || Vector3.Distance(expected.maximumWorld, actual.maximumWorld) > .005) {
        throw new Error('木橋未對齊原路面：' + a.name);
      }
    }
    shippedParts.push(old);
    replacements.push(...after);
  }
  for (const part of shippedParts) part.setEnabled(false);
  return {
    meshes: [...road.meshes.filter(mesh => !assembly.replaces.some(name => belongs(mesh, name))), ...replacements],
    proof: '手繪木橋 · bridge.glb · SHA-256 ' + checksum,
  };
}
