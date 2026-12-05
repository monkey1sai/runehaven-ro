import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { afterEach, describe, expect, it } from 'vitest';
import { loadHarborModelContainer } from '../src/scenes/harbor/animated-model';
import { loadMillEffects, millEffectCue } from '../src/scenes/harbor/mill-effects';
import { alignWeaponSweep, meleeActionSpeed, weaponSweepEdge, weaponSweepSampler } from '../src/scenes/harbor/mill-weapon-sweep';

const candidates = 'assets_raw/world/harbor/pilot/shore-quality/';
const published = 'public/assets/world/harbor/heroes/';
const scenarios = [
  ['barbarian', published + 'barbarian-tripo.glb', 'axe', 'axe-sweep'],
  ['barbarian', candidates + 'barbarian-axes/barbarian.glb', 'axe', 'axe-sweep'],
  ['barbarian', candidates + 'barbarian-ember/barbarian.glb', 'axe', 'axe-sweep'],
  ['paladin', candidates + 'paladin-armor/paladin.glb', 'holyStrike', 'holy-strike'],
  ['paladin', candidates + 'paladin-shield/paladin.glb', 'holyStrike', 'holy-strike'],
  ['paladin', candidates + 'paladin.glb', 'holyStrike', 'holy-strike'],
  ['paladin', published + 'paladin.glb', 'holyStrike', 'holy-strike'],
] as const;

describe('mill weapon swing visuals', () => {
  const engine = new NullEngine();
  afterEach(() => engine.scenes.slice().forEach(scene => scene.dispose()));

  it.each(scenarios)('covers both equipped %s weapons in %s', async (job, heroFile, effect, fxFile) => {
    const scene = new Scene(engine);
    const model = await loadHarborModelContainer(scene, new Uint8Array(readFileSync(heroFile)));
    model.addAllToScene();
    const actor = new TransformNode('actor', scene);
    actor.position.set(12.37, 0, 42.63);
    actor.rotation.y = .96;
    for (const node of model.rootNodes) node.parent = actor;
    const clip = model.animationGroups.find(animation => animation.name === 'Action')!;
    clip.start(false);
    clip.pause();
    const fps = clip.targetedAnimations[0].animation.framePerSecond;
    const sample = weaponSweepSampler(actor, job);
    const variants = actor.getChildTransformNodes().filter(node => /^Gear_(primary|alternate)$/.test(node.name));
    const fx = await loadMillEffects(scene, { id: effect, bytes: new Uint8Array(readFileSync(candidates + fxFile + '.glb')) });
    const ground = scene.getTransformNodeByName('Mill holy seal');
    const measuredTips: Vector3[] = [];
    for (const name of ['Gear_primary', 'Gear_alternate']) {
      for (const variant of variants) variant.setEnabled(variant.name === name);
      for (const time of [millEffectCue(job, 480).launchMs + 24, 480]) {
        clip.goToFrame(clip.from + (time / 1000 - 1 / 30) * fps);
        const previous = sample()!;
        clip.goToFrame(clip.from + time / 1000 * fps);
        const current = sample()!;
        expect(Vector3.Distance(current.grip, current.edge)).toBeGreaterThan(.25);
        fx.strike(job, actor.position, { x: 13.43, z: 43.37 }, 480);
        fx.update(time);
        const baseline = fx.inspectWeaponSweep(current, previous, false);
        const groundBefore = ground?.computeWorldMatrix(true).clone();
        const fitted = fx.inspectWeaponSweep(current, previous, true);
        expect(Vector3.Distance(fitted, current.edge)).toBeLessThan(.001);
        expect(Vector3.Distance(baseline, fitted)).toBeGreaterThan(.10);
        const root = scene.getTransformNodeByName('Mill effect ' + effect)!;
        const trailSize = job === 'barbarian' ? .72 : 1;
        expect(root.scaling.asArray()).toEqual([trailSize, trailSize, trailSize]);
        expect(root.rotationQuaternion?.length()).toBeCloseTo(1);
        if (groundBefore) expect(ground!.computeWorldMatrix(true).equals(groundBefore)).toBe(true);
        fx.clearStrike();
        expect(root.isEnabled()).toBe(false);
        if (ground) expect(ground.isEnabled()).toBe(false);
        if (time === 480) measuredTips.push(current.edge);

        let renderPose = previous;
        fx.strike(job, actor.position, { x: 13.43, z: 43.37 }, 480, () => renderPose);
        fx.update(time - 33);
        scene.onBeforeRenderObservable.notifyObservers(scene);
        renderPose = current;
        fx.update(33);
        scene.onBeforeRenderObservable.notifyObservers(scene);
        expect(Vector3.Distance(weaponSweepEdge(job, root), current.edge)).toBeLessThan(.001);
        fx.clearStrike();
      }

      // Drive the normal render callback at the actual skill windup with the two equipped meshes.
      actor.position.set(0, 0, 0);
      actor.rotation.y = 0;
      fx.strike(job, actor.position, { x: 0, z: 1.3 }, 480, sample);
      let last = 0;
      for (let tick = 0; tick <= 70; tick++) {
        const time = tick === 58 ? 480 : tick * 1000 / 120;
        clip.goToFrame(clip.from + time / 1000 * fps * meleeActionSpeed(job, 480));
        const raw = sample()!;
        if (tick === 58 && ground) {
          expect(ground.isEnabled()).toBe(false);
          fx.landStrike({ x: .1, z: 2.9 });
        }
        fx.update(time - last);
        scene.onBeforeRenderObservable.notifyObservers(scene);
        const rendered = sample()!;
        if (tick === 58) {
          expect(rendered.edge.y).toBeLessThan(1.40);
          expect(rendered.edge.z).toBeGreaterThan(.70);
          expect(Math.abs(rendered.edge.subtract(rendered.grip).length() - raw.edge.subtract(raw.grip).length())).toBeLessThan(.001);
          const effectRoot = scene.getTransformNodeByName('Mill effect ' + effect)!;
          expect(Vector3.Distance(weaponSweepEdge(job, effectRoot), rendered.edge)).toBeLessThan(.001);
          expect(actor.position.asArray()).toEqual([0, 0, 0]);
          if (ground) {
            expect(ground.isEnabled()).toBe(true);
            expect(ground.position.asArray()).toEqual([.1, .025, 2.9]);
          }
        }
        scene.onAfterRenderObservable.notifyObservers(scene);
        expect(Vector3.Distance(sample()!.edge, raw.edge)).toBeLessThan(.001);
        last = time;
      }
      fx.update(250);
      expect(scene.getTransformNodeByName('Mill effect ' + effect)!.isEnabled()).toBe(false);
      if (ground) expect(ground.isEnabled()).toBe(false);
      actor.position.set(12.37, 0, 42.63);
      actor.rotation.y = .96;
    }
    expect(Vector3.Distance(measuredTips[0], measuredTips[1])).toBeGreaterThan(.02);
  });

  it('handles a stationary or parallel pose without generating an invalid plane', () => {
    const pose = { grip: Vector3.Zero(), edge: Vector3.Up() };
    expect(alignWeaponSweep('barbarian', pose, Vector3.Zero())).toBeUndefined();
    expect(alignWeaponSweep('paladin', pose, Vector3.Up())).toBeUndefined();
  });

  it('rotates both authored arc planes into the actual weapon motion plane', () => {
    const pose = { grip: new Vector3(1, 1, 1), edge: new Vector3(1.4, 1.7, 1.4) };
    const movement = new Vector3(.18, -.18, .09);
    const normal = Vector3.Cross(pose.edge.subtract(pose.grip), movement).normalize();
    for (const [job, sourceNormal] of [
      ['barbarian', Vector3.Up()],
      ['paladin', Vector3.Right()],
    ] as const) {
      const { rotation } = alignWeaponSweep(job, pose, movement)!;
      const rendered = sourceNormal.rotateByQuaternionToRef(rotation, Vector3.Zero());
      // The axe's raised cutting bevel is 34 mm above its authored sweep plane.
      expect(Math.abs(Vector3.Dot(rendered, normal))).toBeGreaterThan(Math.cos(2 * Math.PI / 180));
    }
  });
});
