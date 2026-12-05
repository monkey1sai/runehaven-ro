import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadAnimatedModel } from '../src/scenes/harbor/animated-model';
import { mineralBeetleOpenSeconds } from '../src/data/world/continent-encounters';

function actorSource(names = ['Idle', 'Run', 'Action', 'Hit']) {
  const data = Buffer.alloc(68);
  [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0.1, 0].forEach((value, index) => {
    data.writeFloatLE(value, index * 4);
  });
  return 'data:' + JSON.stringify({
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [
      { name: 'Root_Hero', children: [1, 2] },
      { name: 'Grip_R', children: [3, 4] },
      { name: 'Grip_L' },
      { name: 'Gear_primary', mesh: 0 },
      { name: 'Gear_alternate', mesh: 0 },
    ],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    buffers: [{ byteLength: data.length, uri: 'data:application/octet-stream;base64,' + data.toString('base64') }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 36, byteLength: 8 },
      { buffer: 0, byteOffset: 44, byteLength: 24 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
      { bufferView: 1, componentType: 5126, count: 2, type: 'SCALAR', min: [0], max: [1] },
      { bufferView: 2, componentType: 5126, count: 2, type: 'VEC3' },
    ],
    animations: names.map(name => ({
      name,
      samplers: [{ input: 1, output: 2 }],
      channels: [{ sampler: 0, target: { node: 1, path: 'translation' } }],
    })),
  });
}

describe('Harbor animated model', () => {
  let engine: NullEngine;
  let scene: Scene;
  let shadows: ShadowGenerator;
  let parent: TransformNode;

  beforeEach(() => {
    engine = new NullEngine();
    scene = new Scene(engine);
    parent = new TransformNode('Actor parent', scene);
    shadows = new ShadowGenerator(32, new DirectionalLight('Light', Vector3.Down(), scene));
  });
  afterEach(() => engine.dispose());

  it('mounts grip variants, switches only this actor and releases its meshes and shadows', async () => {
    const [first, second] = await Promise.all([
      loadAnimatedModel(scene, actorSource(), parent, shadows, true),
      loadAnimatedModel(scene, actorSource(), parent, shadows, true),
    ]);
    const variant = (actor: typeof first, name: string) => actor.root.getDescendants().find(node => node.name === name);
    const firstPrimary = variant(first, 'Gear_primary');
    const firstAlternate = variant(first, 'Gear_alternate');
    const secondPrimary = variant(second, 'Gear_primary');

    expect(first.root.parent).toBe(parent);
    expect(firstAlternate?.parent?.name).toBe('Grip_R');
    expect(firstPrimary?.isEnabled()).toBe(true);
    expect(firstAlternate?.isEnabled()).toBe(false);
    first.equip('alternate');
    expect(firstAlternate?.isEnabled()).toBe(true);
    expect(firstPrimary?.isEnabled()).toBe(false);
    expect(secondPrimary?.isEnabled()).toBe(true);

    const remaining = second.root.getChildMeshes().filter(mesh => mesh.getTotalVertices() > 0);
    first.dispose();
    first.dispose();
    expect(shadows.getShadowMap()?.renderList?.map(mesh => mesh.uniqueId).sort())
      .toEqual(remaining.map(mesh => mesh.uniqueId).sort());
    expect(second.root.isDisposed()).toBe(false);
    expect(scene.animationGroups).toHaveLength(4);
  });

  it('resumes the requested locomotion when actions end and stops hidden actors', async () => {
    const actor = await loadAnimatedModel(scene, actorSource(['Idle', 'Run', 'Rig|Action', 'Hit']), parent, shadows);
    const playing = () => scene.animationGroups.filter(group => group.isPlaying).map(group => group.name);
    expect(playing()).toEqual(['Idle']);
    actor.act('Action');
    actor.move(true);
    expect(actor.playingAction).toBe(true);
    expect(playing()).toEqual(['Rig|Action']);
    scene.animationGroups.find(group => group.name === 'Rig|Action')?.stop();
    expect(playing()).toEqual(['Run']);
    expect(actor.playingAction).toBe(false);
    actor.act('Action');
    actor.act('Hit');
    expect(actor.playingAction).toBe(false);
    expect(playing()).toEqual(['Hit']);
    actor.setVisible(false);
    expect(actor.root.isEnabled()).toBe(false);
    expect(playing()).toEqual([]);
    actor.setVisible(true);
    expect(actor.root.isEnabled()).toBe(true);
    expect(playing()).toEqual(['Run']);
  });

  it('rejects missing clips without adding a partial actor to the scene', async () => {
    await expect(loadAnimatedModel(scene, actorSource(['Idle', 'Run', 'Action']), parent, shadows, true))
      .rejects.toThrow('Missing usable Hit animation');
    expect(parent.getChildren()).toHaveLength(0);
    expect(scene.meshes).toHaveLength(0);
    expect(scene.animationGroups).toHaveLength(0);
  });

  it('restarts a repeated action at its new speed and cancels into the requested locomotion', async () => {
    const actor = await loadAnimatedModel(scene, actorSource(), parent, shadows);
    const action = scene.getAnimationGroupByName('Action')!;
    actor.act('Action', 2);
    action.goToFrame(action.to / 2);
    actor.move(true);
    actor.act('Action', 3);
    expect(action.speedRatio).toBe(3);
    expect(action.animatables[0].masterFrame).toBe(action.from);
    expect(scene.animationGroups.filter(group => group.isPlaying)).toEqual([action]);
    actor.cancelAction();
    expect(scene.animationGroups.filter(group => group.isPlaying).map(group => group.name)).toEqual(['Run']);
  });

  it('keeps the actual mineral beetle shell bones open through hits and closes into locomotion when released', async () => {
    const path = new URL('../assets_raw/world/harbor/pilot/continent-mineral-beetle/creature.glb', import.meta.url);
    const actor = await loadAnimatedModel(scene, new Uint8Array(readFileSync(path)), parent, shadows);
    const action = scene.getAnimationGroupByName('Action')!;
    const shell = ['shell_L', 'shell_R'].map(name => scene.getTransformNodeByName(name)!);
    const rotations = () => shell.map(node => node.rotationQuaternion!.clone());
    actor.act('Action', mineralBeetleOpenSeconds / 1.9);
    action.goToFrame(action.from);
    const closed = rotations();
    actor.holdAction(mineralBeetleOpenSeconds);
    const opened = rotations();
    for (const [i, rotation] of opened.entries()) {
      expect(Math.abs(Quaternion.Dot(closed[i], rotation))).toBeLessThan(0.98);
    }
    expect(action.isPlaying).toBe(false);
    expect(action.animatables[0].masterFrame).toBeCloseTo(mineralBeetleOpenSeconds * action.targetedAnimations[0].animation.framePerSecond);

    actor.act('Hit');
    actor.move(true);
    expect(scene.animationGroups.filter(group => group.isPlaying)).toEqual([]);
    expect(rotations()).toEqual(opened);
    actor.move(false);
    actor.cancelAction();
    const idle = scene.getAnimationGroupByName('Idle')!;
    expect(idle.isPlaying).toBe(true);
    idle.goToFrame(idle.from);
    for (const [i, rotation] of rotations().entries()) {
      expect(Math.abs(Quaternion.Dot(opened[i], rotation))).toBeLessThan(0.98);
    }
  });

  it('releases imports that finish after the parent has been disposed', async () => {
    const pending = loadAnimatedModel(scene, actorSource(), parent, shadows, true);
    parent.dispose();
    await expect(pending).rejects.toThrow('Harbor actor parent is no longer active');
    expect(scene.meshes).toHaveLength(0);
    expect(scene.animationGroups).toHaveLength(0);
    expect(shadows.getShadowMap()?.renderList).toHaveLength(0);
  });
});
import { readFileSync } from 'node:fs';
