import { describe, expect, it } from 'vitest';
import { Bone } from '@babylonjs/core/Bones/bone';
import { Skeleton } from '@babylonjs/core/Bones/skeleton';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { ferryFoliage, ferryFoliageModes, readStageGlb, readStageLandmarkLayout, readStageLayout } from '../src/scenes/harbor/model-stage-files';
import { presentStageModels } from '../src/scenes/harbor/model-stage-render';
import { createStageRun, stageRunMoments } from '../src/scenes/harbor/model-stage-run';
import { stageSkillActorSource, stageSkillClock } from '../src/scenes/harbor/model-stage-skill';
import { MILL_COMBAT } from '../src/scenes/harbor/mill-combat';
import { millEffectCue } from '../src/scenes/harbor/mill-effects';
import { linkStageWardrobe, stageWardrobeJob } from '../src/scenes/harbor/model-stage-wardrobe';

function model(manifest: object): Blob {
  const json = JSON.stringify(manifest);
  const body = new TextEncoder().encode(json.padEnd(Math.ceil(json.length / 4) * 4));
  const file = new Uint8Array(20 + body.length);
  const view = new DataView(file.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, file.byteLength, true);
  view.setUint32(12, body.length, true);
  view.setUint32(16, 0x4e4f534a, true);
  file.set(body, 20);
  return new Blob([file]);
}

it('gives a slow frame both the projectile launch and impact before advancing into the tail', () => {
  const hitMs = MILL_COMBAT.rangedWindupMs;
  const { launchMs } = millEffectCue('necromancer', hitMs);
  const tick = stageSkillClock(launchMs, hitMs);
  expect(tick(hitMs + 80)).toEqual({ elapsedMs: launchMs, deltaMs: launchMs, hit: false });
  expect(tick(hitMs + 95)).toEqual({ elapsedMs: hitMs, deltaMs: hitMs - launchMs, hit: true });
  expect(tick(hitMs + 110)).toEqual({ elapsedMs: hitMs + 110, deltaMs: 110, hit: false });
});

it('crosses the ground warning deadline once at exactly the gameplay duration', () => {
  const tick = stageSkillClock(0, MILL_COMBAT.warningMs);
  expect(tick(1099)).toMatchObject({ elapsedMs: 1099, hit: false });
  expect(tick(1130)).toMatchObject({ elapsedMs: 1100, hit: true });
  expect(tick(1148)).toMatchObject({ elapsedMs: 1148, hit: false });
});

it('uses fixed harbor steps to run, turn and stop at the same frames on slow and fast displays', () => {
  function replay(frameMs: number) {
    const run = createStageRun();
    const moments = [...Object.values(stageRunMoments), 1900];
    let clockMs = 0;
    return moments.map(timeMs => {
      for (clockMs += frameMs; clockMs < timeMs; clockMs += frameMs) run.advance(clockMs);
      clockMs = timeMs;
      const state = run.advance(clockMs);
      return { ...run.position, facing: run.rotation.y, ...state };
    });
  }
  const frames = replay(40);
  expect(frames).toEqual(replay(100));
  const [launch, turn, stop, end] = frames;
  expect(launch).toMatchObject({ phase: '起跑', walking: true, x: 12.1 });
  expect(launch.z).toBeGreaterThan(41);
  expect(turn).toMatchObject({ phase: '轉向', walking: true });
  expect(turn.x).toBeGreaterThan(launch.x);
  expect(turn.facing).toBeGreaterThan(launch.facing);
  expect(stop).toMatchObject({ phase: '急停', walking: false });
  expect(stop.x).toBeCloseTo(14.4725);
  expect(stop.z).toBeCloseTo(43.3725);
  expect(end).toMatchObject({ done: true, walking: false, x: stop.x, z: stop.z, facing: stop.facing });
});

describe('shore model stage files', () => {
  it('adds the west copse replacement without changing the two earlier foliage views', () => {
    const { original, candidate, 'low-west': west } = ferryFoliageModes;
    expect(original).toEqual({ hiddenRoots: [], assets: [] });
    expect(candidate).toEqual({
      hiddenRoots: ['Lookdev_Riparian_Ash'],
      assets: [ferryFoliage.trees, ferryFoliage.scrub],
    });
    expect(west.hiddenRoots).toEqual([...candidate.hiddenRoots, 'Lookdev_Foothill_Copses']);
    expect(west.assets).toEqual([...candidate.assets, {
      name: 'ferry-west-bank-scrub.glb',
      sha: '2f9f7d63db8be17ef5b976c16906dbb5f8ad3dfa9a8e565484f66e337f3b5b77',
      placements: [{ position: [0, -0.6324735, 0], yaw: Math.PI, scale: 1 }],
    }]);
  });

  it('keeps old foliage until compilation finishes and only reports ready after drawing the replacement', async () => {
    const events: string[] = [];
    let presented = false;
    const render = () => {
      events.push(presented ? 'candidate drawn' : 'original drawn');
      return Promise.resolve();
    };
    await presentStageModels(() => events.length === 2, render, () => { presented = true; });
    expect(events).toEqual(['original drawn', 'original drawn', 'candidate drawn']);
  });

  it('selects the shoulder and boot rig of the model chosen for review', () => {
    const path = '/assets_raw/world/harbor/pilot/';
    expect(stageWardrobeJob(path + 'shore-quality/barbarian-ember/barbarian.glb')).toBe('barbarian');
    expect(stageWardrobeJob(path + 'shore-quality/paladin-shield/paladin.glb')).toBe('paladin');
    expect(stageWardrobeJob(path + 'shore-quality/barbarian-ember/barbarian.glb')).toBe('barbarian');
    expect(stageWardrobeJob(path + 'shore-quality/necromancer-tailored-frostbone/necromancer.glb')).toBe('necromancer');
    expect(stageWardrobeJob(path + 'shore-quality/necromancer-tailored-hem/necromancer.glb')).toBe('necromancer');
    expect(stageWardrobeJob(path + 'tripo-heroes/necromancer/necromancer.glb')).toBe('necromancer');
    expect(stageWardrobeJob(path + 'shore-wardrobe-candidates/paladin/g15-boots.glb')).toBeUndefined();
  });

  it('keeps the chosen actor for a matching skill while respecting the published barbarian override', () => {
    expect(stageSkillActorSource('barbarian', false, 'barbarian')).toBe('keep');
    expect(stageSkillActorSource('paladin', true, 'paladin')).toBe('keep');
    expect(stageSkillActorSource('necromancer', false, 'necromancer')).toBe('keep');
    expect(stageSkillActorSource('druid', false, 'necromancer')).toBe('default');
    expect(stageSkillActorSource('barbarian', true, 'barbarian')).toBe('published');
    expect(stageSkillActorSource('barbarian', true, 'barbarian', true)).toBe('keep');
    expect(stageSkillActorSource('barbarian', false, 'barbarian', true)).toBe('default');
  });

  it('pins each landmark to a single distinct original root and an exact asset hash', () => {
    const modules = [
      { root: 'Route_Mill', asset: 'watermill.glb', babylon_world_anchor: [3.01, -0.51, 38], sha256: 'a'.repeat(64) },
      { root: 'Route_Ferry', asset: 'ferry-landing.glb', babylon_world_anchor: [6.14, -0.90, 64.63], sha256: 'b'.repeat(64) },
      { root: 'Route_CityGate', asset: 'city-gate.glb', babylon_world_anchor: [0, -0.4, 6], sha256: 'c'.repeat(64) },
    ];
    const read = (input: unknown[]) => readStageLandmarkLayout(JSON.stringify({ modules: input }));
    expect(read(modules).map(item => [item.root, item.asset])).toEqual([
      ['Route_CityGate', 'city-gate.glb'], ['Route_Mill', 'watermill.glb'], ['Route_Ferry', 'ferry-landing.glb'],
    ]);
    expect(() => read(modules.slice(1))).toThrow('三件');
    expect(() => read([...modules.slice(1), modules[2]])).toThrow('無效');
    expect(() => read([{ ...modules[0], babylon_world_anchor: [0, 4, null] }, ...modules.slice(1)])).toThrow('無效');
    expect(() => read([{ ...modules[0], asset: '../watermill.glb' }, ...modules.slice(1)])).toThrow('無效');
    expect(() => read([{ ...modules[0], sha256: 'latest' }, ...modules.slice(1)])).toThrow('無效');
  });

  it('keeps embedded GLB bytes and tracks the same input with a stable digest', async () => {
    const file = model({ asset: { version: '2.0' }, images: [{ uri: 'data:image/png;base64,AA==' }] });
    const result = await readStageGlb(file);
    expect(result.bytes.byteLength).toBe(file.size);
    expect(result.hash).toMatch(/^[a-f0-9]{64}$/);
    expect((await readStageGlb(file)).hash).toBe(result.hash);
  });

  it('rejects LFS pointers, external images and external decoders before the loader', async () => {
    await expect(readStageGlb(new Blob(['version https://git-lfs.github.com/spec/v1']))).rejects.toThrow('GLB 2.0');
    await expect(readStageGlb(model({ images: [{ uri: 'https://example.invalid/file.png' }] })))
      .rejects.toThrow('須內嵌');
    await expect(readStageGlb(model({ extensionsUsed: ['KHR_draco_mesh_compression'] })))
      .rejects.toThrow('外部解碼器');
  });

  it('requires unambiguous model names and finite placement values', () => {
    const ladder = { asset: 'shore-bank-ladder', position: [9.78, 0, 65.58], yaw: 1.08, scale: 1 };
    expect(readStageLayout(JSON.stringify({ props: [ladder] }))).toEqual([ladder]);
    expect(() => readStageLayout(JSON.stringify({ props: [ladder, ladder] }))).toThrow('無效');
    expect(() => readStageLayout(JSON.stringify({ props: [{ ...ladder, asset: '../other' }] }))).toThrow('無效');
    expect(() => readStageLayout(JSON.stringify({ props: [{ ...ladder, position: [0, null, 0] }] }))).toThrow('無效');
  });

  it('drives a garment from the matching hero pose and rejects a different fit before linking', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const rest = Matrix.Translation(0, 0.8, 0);
      const hero = new Skeleton('Hero', 'hero', scene);
      const source = new Bone('Torso', hero, null, rest);
      const controller = new TransformNode('Animated torso', scene);
      source.linkTransformNode(controller);

      const wardrobe = new Skeleton('Vest', 'vest', scene);
      const vestBone = new Bone('Torso', wardrobe, null, rest.clone());
      const wrongSize = new Skeleton('Wrong size', 'wrong-size', scene);
      new Bone('Torso', wrongSize, null, Matrix.Translation(0, 1, 0));
      expect(() => linkStageWardrobe(hero, [wardrobe, wrongSize])).toThrow('Torso');
      expect(vestBone.getTransformNode()).toBeNull();

      linkStageWardrobe(hero, [wardrobe]);
      controller.position.set(0.16, 0.82, 0.02);
      wardrobe.prepare(true);
      expect(vestBone.getTransformNode()).toBe(controller);
      expect(vestBone.position.asArray()).toEqual(controller.position.asArray());
    } finally {
      engine.dispose();
    }
  });
});
