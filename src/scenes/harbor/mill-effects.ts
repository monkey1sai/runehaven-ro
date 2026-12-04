/// <reference types="vite/client" />
import '@babylonjs/loaders/glTF';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Quaternion } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { harborMillEffects, pagesMillEffects } from '../../data/world/harbor-mill-effects';
import type { HarborJob } from './character-profile';
import type { GroundPoint } from './movement';

type EffectId = keyof typeof harborMillEffects;
type AttackMotion = { effect: Exclude<EffectId, 'warning' | 'ring'> } & (
  | { mode: 'flight'; flightMs: number; tip: number; lift: number }
  | { mode: 'melee'; beforeMs: number; afterMs: number; reach: number; turn: number }
);

const motion: Readonly<Record<HarborJob, AttackMotion>> = {
  barbarian: { effect: 'axe', mode: 'melee', beforeMs: 150, afterMs: 110, reach: 1.30, turn: 1.30 },
  paladin: { effect: 'holyStrike', mode: 'melee', beforeMs: 125, afterMs: 185, reach: 1.30, turn: 0.40 },
  assassin: { effect: 'pierce', mode: 'melee', beforeMs: 80, afterMs: 100, reach: 1.28, turn: 0 },
  necromancer: { effect: 'spear', mode: 'flight', flightMs: 250, tip: 0.46, lift: 0 },
  druid: { effect: 'wrath', mode: 'flight', flightMs: 330, tip: 0.46, lift: 0.32 },
};

type Strike = {
  motion: AttackMotion;
  from: GroundPoint;
  target: GroundPoint;
  windupMs: number;
  elapsedMs: number;
};

const boltColor = { necromancer: '#89c8ca', druid: '#bfcb77' };
const boltFadeMs = 55;

function opacity(meshes: readonly AbstractMesh[], value: number) {
  for (const mesh of meshes) mesh.visibility = value;
}

export async function loadMillEffects(scene: Scene) {
  const effects = Object.keys(import.meta.env.MODE === 'pages' ? pagesMillEffects : harborMillEffects) as EffectId[];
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

  const mounted = Object.fromEntries(assets.map(asset => [asset.id, mount(asset)]));
  const { warning, ring } = mounted;
  const bolt = CreateSphere('Mill basic bolt', { diameter: 0.14, segments: 8 }, scene);
  const boltMaterial = new StandardMaterial('Mill basic bolt glow', scene);
  boltMaterial.disableLighting = true;
  bolt.material = boltMaterial;
  bolt.scaling.z = 2;
  bolt.isPickable = false;
  bolt.setEnabled(false);
  let basic: Omit<Strike, 'motion'> | undefined;
  let strike: Strike | undefined;
  let disposed = false;
  const clearBasic = () => {
    basic = undefined;
    bolt.setEnabled(false);
  };
  function updateBasic(dtMs: number) {
    if (!basic) return;
    basic.elapsedMs += dtMs;
    const { elapsedMs, windupMs, from, target } = basic;
    const launchMs = windupMs / 2;
    if (elapsedMs < launchMs) return;
    if (elapsedMs >= windupMs + boltFadeMs) { clearBasic(); return; }
    const progress = Math.min(1, (elapsedMs - launchMs) / launchMs);
    const dx = target.x - from.x, dz = target.z - from.z;
    bolt.position.set(from.x + dx * progress, 1.18 - 0.28 * progress, from.z + dz * progress);
    bolt.rotation.y = Math.atan2(dx, dz);
    bolt.visibility = 1 - Math.max(0, elapsedMs - windupMs) / boltFadeMs;
    bolt.setEnabled(true);
  }
  const clearStrike = () => {
    if (strike) mounted[strike.motion.effect].root.setEnabled(false);
    strike = undefined;
  };
  const clearWarning = () => warning.root.setEnabled(false);
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    scene.onDisposeObservable.removeCallback(dispose);
    bolt.dispose(false, true);
    for (const effect of Object.values(mounted)) effect.dispose();
  };
  scene.onDisposeObservable.addOnce(dispose);

  return {
    showWarning(center: GroundPoint, radius: number) {
      warning.root.position.set(center.x, 0.018, center.z);
      warning.root.scaling.set(radius, 1, radius);
      warning.root.setEnabled(true);
    },
    clearWarning,
    basicBolt(job: keyof typeof boltColor, from: GroundPoint, target: GroundPoint, windupMs: number) {
      clearBasic();
      boltMaterial.emissiveColor = Color3.FromHexString(boltColor[job]);
      basic = { from: { x: from.x, z: from.z }, target: { x: target.x, z: target.z }, windupMs, elapsedMs: 0 };
    },
    landBasic(target: GroundPoint) {
      if (!basic) return;
      basic.target = { x: target.x, z: target.z };
      basic.elapsedMs = basic.windupMs;
      updateBasic(0);
    },
    clearBasic,
    strike(job: HarborJob, from: GroundPoint, target: GroundPoint, windupMs: number) {
      clearBasic();
      clearStrike();
      strike = {
        motion: motion[job],
        from: { x: from.x, z: from.z },
        target: { x: target.x, z: target.z },
        windupMs,
        elapsedMs: 0,
      };
    },
    aim(target: GroundPoint, from?: GroundPoint) {
      if (basic && basic.elapsedMs < basic.windupMs) {
        basic.target.x = target.x;
        basic.target.z = target.z;
        if (from && basic.elapsedMs < basic.windupMs / 2) {
          basic.from.x = from.x;
          basic.from.z = from.z;
        }
      }
      if (!strike || strike.elapsedMs >= strike.windupMs) return;
      strike.target.x = target.x;
      strike.target.z = target.z;
      const lead = strike.motion.mode === 'flight' ? strike.motion.flightMs : 0;
      const launch = Math.max(0, strike.windupMs - lead);
      if (from && strike.elapsedMs < launch) {
        strike.from.x = from.x;
        strike.from.z = from.z;
      }
    },
    update(dtMs: number) {
      updateBasic(dtMs);
      if (!strike) return;
      strike.elapsedMs += dtMs;
      const { motion, elapsedMs, windupMs, from, target } = strike;
      const { root, meshes } = mounted[motion.effect];
      const dx = target.x - from.x;
      const dz = target.z - from.z;
      const distance = Math.hypot(dx, dz);
      const facing = Math.atan2(dx, dz);
      if (motion.mode === 'flight') {
        const flight = Math.min(windupMs, motion.flightMs);
        if (elapsedMs < windupMs - flight) return;
        if (elapsedMs > windupMs + 55) { clearStrike(); return; }
        const progress = flight ? Math.min(1, (elapsedMs - windupMs + flight) / flight) : 1;
        const tipOffset = Math.min(motion.tip, distance * 0.8);
        const path = distance ? (1 - tipOffset / distance) * progress : 0;
        const height = 1.18 - 0.28 * progress + motion.lift * Math.sin(Math.PI * progress);
        root.position.set(from.x + dx * path, height, from.z + dz * path);
        root.rotation.y = facing;
        root.scaling.z = tipOffset / motion.tip;
        opacity(meshes, Math.max(0, 1 - Math.max(0, elapsedMs - windupMs) / 55));
        root.setEnabled(true);
        return;
      }
      const start = Math.max(0, windupMs - motion.beforeMs);
      const finish = windupMs + motion.afterMs;
      if (elapsedMs < start) return;
      if (elapsedMs >= finish) { clearStrike(); return; }
      const progress = (elapsedMs - start) / (finish - start);
      root.position.set(from.x, 1.02, from.z);
      root.rotation.y = facing + motion.turn * (elapsedMs - windupMs) / (finish - start);
      root.scaling.z = Math.max(0.8, distance / motion.reach);
      opacity(meshes, Math.min(1, progress * 6, (1 - progress) * 4));
      root.setEnabled(true);
    },
    clearStrike,
    clear() {
      clearBasic();
      clearStrike();
      clearWarning();
    },
    wearRing(heroRoot: TransformNode | null, equipped: boolean) {
      if (!ring) return;
      const grip = equipped ? heroRoot?.getChildTransformNodes().find(node => node.name === 'Grip_L') : undefined;
      ring.root.setEnabled(Boolean(grip));
      ring.root.parent = grip ?? null;
      ring.root.position.set(0, -0.016, 0.011);
    },
    dispose,
  };
}
