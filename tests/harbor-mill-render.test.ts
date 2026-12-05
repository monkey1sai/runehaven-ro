import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pagesMillEffects } from '../src/data/world/harbor-mill-effects';
import { loadMillEffects, millEffectCue } from '../src/scenes/harbor/mill-effects';

vi.mock('../src/data/world/harbor-mill-effects', async importOriginal => {
  const { harborMillEffects, pagesMillEffects } = await importOriginal<typeof import('../src/data/world/harbor-mill-effects')>();
  return {
    pagesMillEffects,
    harborMillEffects: Object.fromEntries(Object.entries(harborMillEffects).map(([id, asset]) => [
      id,
      { ...asset, url: 'data:model/gltf-binary;base64,' + readFileSync('public' + asset.url).toString('base64') },
    ])),
  };
});

describe('Harbor mill effects', () => {
  let engine: NullEngine;
  let scene: Scene;
  const effect = (id: string) => scene.getTransformNodeByName(`Mill effect ${id}`)!;

  beforeEach(() => {
    engine = new NullEngine();
    scene = new Scene(engine);
  });
  afterEach(() => engine.dispose());

  it('loads only the selected inspection geometry and holds a real launch or hit cue', async () => {
    for (const [job, windupMs] of [
      ['barbarian', 480], ['paladin', 480], ['assassin', 480], ['necromancer', 920], ['druid', 920],
    ] as const) {
      const { id, launchMs } = millEffectCue(job, windupMs);
      const bytes = new Uint8Array(readFileSync('public' + pagesMillEffects[id].url));
      const visual = await loadMillEffects(scene, { id, bytes });
      const attack = effect(id);
      const from = { x: 0, z: 0 }, target = { x: 0, z: 3 };
      expect(effect('ring')).toBeNull();
      expect(effect('warning')).toBeNull();
      visual.strike(job, from, target, windupMs);
      visual.update(launchMs - 1);
      expect(attack.isEnabled()).toBe(false);
      visual.update(25);
      expect(attack.isEnabled()).toBe(true);
      visual.update(windupMs - launchMs - 24);
      expect(attack.isEnabled()).toBe(true);
      visual.dispose();
    }
    const id = 'warning';
    const bytes = new Uint8Array(readFileSync('public' + pagesMillEffects[id].url));
    const visual = await loadMillEffects(scene, { id, bytes });
    visual.showWarning({ x: 2, z: 3 }, 2.1);
    expect(effect(id).position.asArray()).toEqual([2, 0.018, 3]);
    expect(effect('ring')).toBeNull();
    visual.dispose();
    await expect(loadMillEffects(scene, { id: 'axe', bytes })).rejects.toThrow('FX_Axe_Sweep');
  });

  it('measures a real mesh against the event origin and can compare a right-grip staging correction', async () => {
    const aimed = { x: 1, z: 4 };
    const shoulder = { x: 0, z: 1 };
    const grip = new Vector3(0.7, 1.43, 1.8);
    for (const [job, id, windup] of [['paladin', 'holyStrike', 480], ['necromancer', 'spear', 920]] as const) {
      const { launchMs } = millEffectCue(job, windup);
      const bytes = new Uint8Array(readFileSync('public' + pagesMillEffects[id].url));
      const visual = await loadMillEffects(scene, { id, bytes });
      visual.strike(job, shoulder, aimed, windup);
      visual.update(launchMs + 24);
      const original = visual.inspectGrip(grip, false);
      const shifted = visual.inspectGrip(grip, true);
      expect(original.eventOrigin.x).toBe(shoulder.x);
      expect(original.eventOrigin.z).toBe(shoulder.z);
      expect(Vector3.Distance(grip, shifted.renderedOrigin)).toBeLessThan(Vector3.Distance(grip, original.renderedOrigin));
      if (job === 'paladin') {
        expect(Vector3.Distance(grip, shifted.renderedOrigin)).toBeLessThan(1e-5);
        expect(Vector3.Distance(original.renderedTip, shifted.renderedTip)).toBeLessThan(1e-5);
        visual.strike(job, shoulder, aimed, windup);
        visual.update(windup);
        const replayed = visual.inspectGrip(grip, false);
        expect(Vector3.Distance(replayed.renderedTip, replayed.eventTarget)).toBeLessThan(1e-5);
      } else {
        visual.update(windup - launchMs - 24);
        const landed = visual.inspectGrip(grip, true);
        expect(Vector3.Distance(landed.renderedTip, landed.eventTarget)).toBeLessThan(1e-5);
      }
      visual.dispose();
    }
  });

  it('loads the Pages combat effects and supports equipped characters without a ring mesh', async () => {
    vi.stubEnv('MODE', 'pages');
    try {
      const visual = await loadMillEffects(scene);
      expect(effect('ring')).toBeNull();
      for (const id of ['warning', 'axe', 'spear', 'holyStrike', 'pierce', 'wrath']) {
        expect(effect(id)).toBeTruthy();
      }
      visual.wearRing(new TransformNode('equipped hero', scene), true);
      visual.dispose();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('lands spear tip at the current target on the combat clock and clears both attacks', async () => {
    const visual = await loadMillEffects(scene);
    visual.strike('necromancer', { x: 1, z: 0 }, { x: 4, z: 5 }, 920);
    visual.update(669);
    const spear = effect('spear');
    expect(spear.isEnabled()).toBe(false);
    visual.aim({ x: 5, z: 6 }, { x: 2, z: 1 });
    visual.update(1);
    expect(spear.isEnabled()).toBe(true);
    expect(spear.position.asArray()).toEqual([2, 1.18, 1]);
    visual.aim({ x: 4, z: 7 });
    visual.update(250);
    const tip = Vector3.TransformCoordinates(new Vector3(0, 0, 0.46), spear.computeWorldMatrix());
    expect(tip.x).toBeCloseTo(4);
    expect(tip.z).toBeCloseTo(7);
    visual.update(56);
    expect(spear.isEnabled()).toBe(false);

    const heroPosition = new Vector3(0, 0, 0);
    const enemyPosition = new Vector3(0, 0, 2.5);
    visual.strike('barbarian', heroPosition, enemyPosition, 480);
    enemyPosition.x = 2;
    const axe = effect('axe');
    visual.update(320);
    expect(axe.isEnabled()).toBe(false);
    visual.update(160);
    expect(axe.isEnabled()).toBe(true);
    expect(axe.rotation.y).toBeCloseTo(0, 1);
    expect(axe.scaling.z).toBeCloseTo(2.5 / 1.3);
    visual.update(110);
    expect(axe.isEnabled()).toBe(false);
  });

  it('places the exact warning radius, transfers the ring to the active free hand and disposes the pack', async () => {
    const visual = await loadMillEffects(scene);
    const warning = effect('warning');
    expect(warning.isEnabled()).toBe(false);
    visual.showWarning({ x: 13, z: 45 }, 2.3);
    expect(warning.isEnabled()).toBe(true);
    expect(warning.position.asArray()).toEqual([13, 0.018, 45]);
    expect(warning.scaling.asArray()).toEqual([2.3, 1, 2.3]);
    expect(warning.getChildMeshes().every(mesh => !mesh.isPickable)).toBe(true);

    const hero = new TransformNode('preview hero', scene);
    const hand = new TransformNode('Grip_L', scene);
    hand.parent = hero;
    const ring = effect('ring');
    visual.wearRing(hero, true);
    expect(ring.parent).toBe(hand);
    expect(ring.position.asArray()).toEqual([0, -0.016, 0.011]);
    expect(ring.isEnabled()).toBe(true);
    visual.clear();
    expect(warning.isEnabled()).toBe(false);
    expect(ring.isEnabled()).toBe(true);
    visual.wearRing(null, false);
    expect(ring.parent).toBe(null);
    expect(ring.isEnabled()).toBe(false);
    visual.dispose();
    expect(effect('warning')).toBeNull();
    expect(effect('ring')).toBeNull();
    expect(hero.isDisposed()).toBe(false);
  });

  it('flies a small basic bolt to the confirmed target and keeps the skill impact visible', async () => {
    const visual = await loadMillEffects(scene);
    const bolt = scene.getMeshByName('Mill basic bolt')!;
    const from = { x: 1, z: 1 };
    const target = { x: 1, z: 7 };
    visual.strike('necromancer', from, target, 920);
    visual.update(920);
    const spear = effect('spear');
    expect(spear.isEnabled()).toBe(true);

    visual.basicBolt('necromancer', from, target, 360);
    expect(spear.isEnabled()).toBe(true);
    visual.update(179);
    expect(bolt.isEnabled()).toBe(false);
    visual.update(91);
    expect(bolt.isEnabled()).toBe(true);
    expect(bolt.isPickable).toBe(false);
    expect(bolt.position.z).toBeCloseTo(4);
    visual.landBasic({ x: 2, z: 6 });
    expect(bolt.position.x).toBe(2);
    expect(bolt.position.y).toBeCloseTo(0.9);
    expect(bolt.position.z).toBe(6);
    visual.update(56);
    expect(bolt.isEnabled()).toBe(false);

    visual.basicBolt('druid', from, target, 360);
    visual.update(270);
    expect(bolt.isEnabled()).toBe(true);
    visual.strike('druid', from, target, 920);
    expect(bolt.isEnabled()).toBe(false);
    visual.dispose();
    expect(scene.getMeshByName('Mill basic bolt')).toBeNull();
  });

  it.each([
    { job: 'paladin', id: 'holyStrike', reach: 1.30, beforeMs: 125, afterMs: 185 },
    { job: 'assassin', id: 'pierce', reach: 1.28, beforeMs: 80, afterMs: 100 },
  ] as const)('aims $job’s own model at the opponent on impact', async ({ job, id, reach, beforeMs, afterMs }) => {
    const visual = await loadMillEffects(scene);
    const attack = effect(id);
    visual.strike(job, new Vector3(1, 0, 4), new Vector3(3, 0, 4), 480);
    visual.update(480 - beforeMs - 1);
    expect(attack.isEnabled()).toBe(false);
    visual.aim({ x: 4, z: 3 }, { x: 2, z: 3 });
    visual.update(beforeMs + 1);
    expect(attack.isEnabled()).toBe(true);
    const tip = Vector3.TransformCoordinates(new Vector3(0, 0, reach), attack.computeWorldMatrix());
    expect(tip.x).toBeCloseTo(4);
    expect(tip.z).toBeCloseTo(3);
    expect(effect('axe').isEnabled()).toBe(false);
    visual.update(afterMs);
    expect(attack.isEnabled()).toBe(false);
  });

  it('arcs the druid seed from its launch point and reaches the aimed target at resolution', async () => {
    const visual = await loadMillEffects(scene);
    const seed = effect('wrath');
    visual.strike('druid', new Vector3(2, 0, 1), new Vector3(4, 0, 7), 920);
    visual.update(589);
    expect(seed.isEnabled()).toBe(false);
    visual.update(1);
    expect(seed.position.asArray()).toEqual([2, 1.18, 1]);
    visual.aim({ x: 4, z: 7 }, { x: 30, z: 30 });
    visual.update(165);
    expect(seed.isEnabled()).toBe(true);
    expect(seed.position.y).toBeGreaterThan(1.18);
    expect(seed.position.x).toBeLessThan(4);
    visual.aim({ x: 5, z: 7 });
    visual.update(165);
    const tip = Vector3.TransformCoordinates(new Vector3(0, 0, 0.46), seed.computeWorldMatrix());
    expect(tip.x).toBeCloseTo(5);
    expect(tip.z).toBeCloseTo(7);
    expect(effect('spear').isEnabled()).toBe(false);
    visual.clearStrike();
    expect(seed.isEnabled()).toBe(false);
  });
});
