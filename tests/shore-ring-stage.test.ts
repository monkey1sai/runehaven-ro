import { Bone } from '@babylonjs/core/Bones/bone';
import { Skeleton } from '@babylonjs/core/Bones/skeleton';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { expect, it } from 'vitest';
import { seatStageRing, stageRingCenter, stageRingFit, stageRingGrip } from '../src/scenes/harbor/model-stage-ring';

it('uses the actual skinned left hand and keeps the ring on it as the hand and actor move', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const avatar = new TransformNode('hero', scene);
    const elbow = new TransformNode('Elbow_L', scene);
    const grip = new TransformNode('Grip_L', scene);
    elbow.parent = avatar;
    grip.parent = elbow;
    const skeleton = new Skeleton('hero', 'hero', scene);
    const elbowBone = new Bone('Elbow_L', skeleton, null, Matrix.Identity());
    new Bone('Grip_L', skeleton, elbowBone, Matrix.Identity()).linkTransformNode(grip);
    new Bone('Grip_R', skeleton, elbowBone, Matrix.Identity()).linkTransformNode(new TransformNode('Grip_R', scene));

    expect(stageRingGrip(undefined)).toBeUndefined();
    expect(stageRingGrip(skeleton)).toBe(grip);
    const ring = new TransformNode('ring', scene);
    const fit = stageRingFit('druid');
    seatStageRing(ring, grip, fit);
    ring.computeWorldMatrix(true);
    const origin = ring.getAbsolutePosition().clone();
    avatar.position.set(4, 0, -2);
    elbow.position.y = 1;
    grip.rotation.x = Math.PI / 4;
    ring.computeWorldMatrix(true);

    expect(ring.parent).toBe(grip);
    expect(ring.getAbsolutePosition().subtract(origin).length()).toBeGreaterThan(4);
    expect(ring.getAbsolutePosition().subtract(stageRingCenter(grip, fit)).length()).toBeLessThan(0.00001);
  } finally {
    engine.dispose();
  }
});
