import { Ray } from '@babylonjs/core/Culling/ray';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { Scene } from '@babylonjs/core/scene';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHarborCameraProbe } from '../src/scenes/harbor/camera-clearance';

describe('harbor camera clearance', () => {
  let engine: NullEngine;
  let scene: Scene;
  const torso = new Vector3(0, 1, 0);
  const eye = new Vector3(0, 1, -10);

  beforeEach(() => {
    engine = new NullEngine();
    scene = new Scene(engine);
  });
  afterEach(() => engine.dispose());

  function box(x: number, z: number, width = 1) {
    const mesh = CreateBox('occluder', { width, height: 2, depth: 1 }, scene);
    mesh.material = new StandardMaterial('solid', scene);
    mesh.position.set(x, 1, z);
    mesh.computeWorldMatrix(true);
    return mesh;
  }

  it('keeps the camera between the traveler and the nearest solid mesh', () => {
    box(0, -1);
    const hidden = box(0, -2);
    hidden.setEnabled(false);
    const far = box(0, -8);
    const near = box(0, -6);
    const probe = createHarborCameraProbe(scene, new Set([far, near, hidden]));
    expect(probe(torso, eye)).toBeCloseTo(0.525);
    expect(near.layerMask).not.toBe(0);
    expect(probe(torso, new Vector3(0, 1, 10))).toBe(1);
    expect(probe(torso, new Vector3(0, 1, -2.4))).toBe(1);
  });

  it.each([-1, 1])('clears an obstacle at near-plane side %s', side => {
    const post = box(0.26 * side, -8, 0.12);
    expect(createHarborCameraProbe(scene, new Set([post]))(torso, eye)).toBeCloseTo(0.725);
  });

  it('keeps four meters of framing and restores both close layers on the reverse side', () => {
    const first = box(0, -1);
    first.layerMask = 2;
    const second = box(0, -3);
    const far = box(0, -8);
    const sceneRay = new Ray(torso, new Vector3(0, 0, -1), 10);
    const probe = createHarborCameraProbe(scene, new Set([first, second, far]));
    expect(probe(torso, eye)).toBeCloseTo(0.4);
    expect(probe(torso, eye)).toBeCloseTo(0.4);
    expect(first.layerMask).toBe(0);
    expect(second.layerMask).toBe(0);
    expect(first.isVisible).toBe(true);
    expect(scene.pickWithRay(sceneRay)?.pickedMesh).toBe(far);

    expect(probe(torso, new Vector3(0, 1, 10))).toBe(1);
    expect(first.layerMask).toBe(2);
    expect(second.layerMask).not.toBe(0);
    expect(second.isPickable).toBe(true);
    expect(scene.pickWithRay(sceneRay)?.pickedMesh).toBe(first);
  });

  it('updates moving blockers at the same pose and restores their original state on disposal', () => {
    const paddles = box(2, -2);
    paddles.layerMask = 32;
    paddles.isPickable = false;
    const probe = createHarborCameraProbe(scene, new Set([paddles]));
    expect(probe(torso, eye)).toBe(1);

    paddles.position.x = 0;
    paddles.computeWorldMatrix(true);
    expect(probe(torso, eye, 1)).toBeCloseTo(0.4);
    expect(paddles.layerMask).toBe(0);
    paddles.position.x = 2;
    paddles.computeWorldMatrix(true);
    expect(probe(torso, eye, 2)).toBe(1);
    expect(paddles.layerMask).toBe(32);

    paddles.position.x = 0;
    paddles.computeWorldMatrix(true);
    expect(probe(torso, eye, 3)).toBeCloseTo(0.4);
    scene.dispose();
    expect(paddles.layerMask).toBe(32);
    expect(paddles.isPickable).toBe(false);
  });

  it('reuses the last result until the eye or focus changes', () => {
    const pick = vi.spyOn(scene, 'multiPickWithRay');
    const probe = createHarborCameraProbe(scene, new Set());
    expect(probe(torso, eye)).toBe(1);
    expect(probe(torso.clone(), eye.clone())).toBe(1);
    expect(pick).toHaveBeenCalledTimes(3);
    expect(probe(torso, new Vector3(10, 1, 0))).toBe(1);
    expect(pick).toHaveBeenCalledTimes(6);
  });

  it('restores hidden geometry and reprobes the same camera pose across a landmark swap', () => {
    const original = box(0, -1);
    original.layerMask = 2;
    const candidate = box(0, -6);
    const candidates = new Set([original]);
    const probe = createHarborCameraProbe(scene, candidates);
    expect(probe(torso, eye)).toBeCloseTo(0.4);
    expect(original.layerMask).toBe(0);

    candidates.delete(original);
    candidates.add(candidate);
    probe.restore();
    expect(original.layerMask).toBe(2);
    expect(original.isPickable).toBe(true);
    expect(probe(torso, eye)).toBeCloseTo(0.525);

    candidates.delete(candidate);
    candidates.add(original);
    probe.restore();
    expect(probe(torso, eye)).toBeCloseTo(0.4);
    expect(candidate.layerMask).not.toBe(0);
  });

  it('keeps the legs visible at a low gate wall that clears the torso', () => {
    const wall = box(0, -2);
    wall.scaling.y = 0.35;
    wall.position.y = 0.35;
    wall.computeWorldMatrix(true);
    const probe = createHarborCameraProbe(scene, new Set([wall]));
    expect(probe(torso, eye)).toBe(1);
    expect(wall.layerMask).not.toBe(0);
    expect(probe(torso, eye, 0, true)).toBe(1);
    expect(wall.layerMask).toBe(0);
    probe(torso, eye);
    expect(wall.layerMask).not.toBe(0);
  });
});
