import '@babylonjs/loaders/glTF';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { Quaternion } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { harborMillEffects } from '../../data/world/harbor-mill-effects';
import type { GroundPoint } from './movement';

const effects = ['axe', 'spear', 'warning', 'ring'] as const;
const spearFlightMs = 250;
const spearTipOffset = 0.46;
const axeSweepMs = 260;
const axeFollowThroughMs = 110;

type Strike = {
  job: 'barbarian' | 'necromancer';
  from: GroundPoint;
  target: GroundPoint;
  windupMs: number;
  elapsedMs: number;
};

function opacity(meshes: readonly AbstractMesh[], value: number) {
  for (const mesh of meshes) mesh.visibility = value;
}

export async function loadMillEffects(scene: Scene) {
  const loaded = await Promise.allSettled(effects.map(async id => ({
    id,
    asset: await LoadAssetContainerAsync(harborMillEffects[id].url, scene),
  })));
  const assets = loaded.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
  const failed = loaded.find(result => result.status === 'rejected');
  if (failed || scene.isDisposed) {
    for (const { asset } of assets) asset.dispose();
    throw failed?.reason ?? new Error('The harbor scene was closed while loading mill effects');
  }

  function mount({ id, asset }: typeof assets[number]) {
    asset.addAllToScene();
    const root = new TransformNode(`Mill effect ${id}`, scene);
    root.setEnabled(false);
    for (const node of asset.rootNodes) {
      node.parent = root;
      // The grip belongs to the converted hero hierarchy. Apply the glTF axis correction once.
      if (id === 'ring' && node instanceof TransformNode && node.name === '__root__') {
        node.rotationQuaternion = Quaternion.Identity();
        node.scaling.setAll(1);
      }
    }
    for (const mesh of asset.meshes) mesh.isPickable = false;
    return {
      root,
      meshes: asset.meshes,
      dispose() {
        asset.dispose();
        root.dispose();
      },
    };
  }

  const [axe, spear, warning, ring] = assets.map(mount);
  let strike: Strike | undefined;
  let disposed = false;
  const clearStrike = () => {
    strike = undefined;
    axe.root.setEnabled(false);
    spear.root.setEnabled(false);
  };
  const clearWarning = () => warning.root.setEnabled(false);
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    scene.onDisposeObservable.removeCallback(dispose);
    axe.dispose();
    spear.dispose();
    warning.dispose();
    ring.dispose();
  };
  scene.onDisposeObservable.addOnce(dispose);

  return {
    showWarning(center: GroundPoint, radius: number) {
      warning.root.position.set(center.x, 0.018, center.z);
      warning.root.scaling.set(radius, 1, radius);
      warning.root.setEnabled(true);
    },
    clearWarning,
    strike(job: Strike['job'], from: GroundPoint, target: GroundPoint, windupMs: number) {
      clearStrike();
      strike = {
        job,
        from: { x: from.x, z: from.z },
        target: { x: target.x, z: target.z },
        windupMs,
        elapsedMs: 0,
      };
    },
    aim(target: GroundPoint, from?: GroundPoint) {
      if (!strike || strike.elapsedMs >= strike.windupMs) return;
      strike.target.x = target.x;
      strike.target.z = target.z;
      const launch = strike.job === 'necromancer' ? Math.max(0, strike.windupMs - spearFlightMs) : strike.windupMs;
      if (from && strike.elapsedMs < launch) {
        strike.from.x = from.x;
        strike.from.z = from.z;
      }
    },
    update(dtMs: number) {
      if (!strike) return;
      strike.elapsedMs += dtMs;
      const { job, elapsedMs, windupMs, from, target } = strike;
      const dx = target.x - from.x;
      const dz = target.z - from.z;
      const distance = Math.hypot(dx, dz);
      const facing = Math.atan2(dx, dz);
      if (job === 'necromancer') {
        const flight = Math.min(windupMs, spearFlightMs);
        if (elapsedMs < windupMs - flight) return;
        if (elapsedMs > windupMs + 55) { clearStrike(); return; }
        const progress = flight ? Math.min(1, (elapsedMs - windupMs + flight) / flight) : 1;
        const tipOffset = Math.min(spearTipOffset, distance * 0.8);
        const path = distance ? (1 - tipOffset / distance) * progress : 0;
        spear.root.position.set(from.x + dx * path, 1.18 - 0.28 * progress, from.z + dz * path);
        spear.root.rotation.y = facing;
        spear.root.scaling.z = tipOffset / spearTipOffset;
        spear.root.setEnabled(true);
        return;
      }
      const start = Math.max(0, windupMs - (axeSweepMs - axeFollowThroughMs));
      const finish = windupMs + axeFollowThroughMs;
      if (elapsedMs < start) return;
      if (elapsedMs >= finish) { clearStrike(); return; }
      const progress = (elapsedMs - start) / (finish - start);
      axe.root.position.set(from.x, 1.02, from.z);
      axe.root.rotation.y = facing + (progress - 0.58) * 1.3;
      axe.root.scaling.z = Math.max(0.8, distance / 1.3);
      opacity(axe.meshes, Math.min(1, progress * 6, (1 - progress) * 4));
      axe.root.setEnabled(true);
    },
    clearStrike,
    clear() {
      clearStrike();
      clearWarning();
    },
    wearRing(heroRoot: TransformNode | null, equipped: boolean) {
      const grip = equipped ? heroRoot?.getChildTransformNodes().find(node => node.name === 'Grip_L') : undefined;
      ring.root.setEnabled(Boolean(grip));
      ring.root.parent = grip ?? null;
      ring.root.position.set(0, -0.016, 0.011);
    },
    dispose,
  };
}
