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
    const near = box(0, -3);
    const probe = createHarborCameraProbe(scene, new Set([far, near, hidden]));
    expect(probe(torso, eye)).toBeCloseTo(0.225);
    expect(probe(torso, new Vector3(0, 1, 10))).toBe(1);
    expect(probe(torso, new Vector3(0, 1, -2.4))).toBe(1);
  });

  it.each([-1, 1])('clears an obstacle at near-plane side %s', side => {
    const post = box(0.26 * side, -8, 0.12);
    expect(createHarborCameraProbe(scene, new Set([post]))(torso, eye)).toBeCloseTo(0.725);
  });

  it('reuses the last result until the eye or focus changes', () => {
    const pick = vi.spyOn(scene, 'pickWithRay');
    const probe = createHarborCameraProbe(scene, new Set());
    expect(probe(torso, eye)).toBe(1);
    expect(probe(torso.clone(), eye.clone())).toBe(1);
    expect(pick).toHaveBeenCalledTimes(3);
    expect(probe(torso, new Vector3(10, 1, 0))).toBe(1);
    expect(pick).toHaveBeenCalledTimes(6);
  });
});
