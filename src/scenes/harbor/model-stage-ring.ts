import type { Skeleton } from '@babylonjs/core/Bones/skeleton';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';

export const stageRingSha = '3ae03811a44d7c89417d577963e74a7dcc9d1a7b54e61c455c1de0000ff0b8b5';
type RingFit = { center: Vector3; scale: number; tilt: number };
// These centers and diameters come from cross sections of the weighted left fingers in each candidate.
const ringFits: Record<string, RingFit> = {
  barbarian: { center: new Vector3(-0.019, 0.145, -0.001), scale: 0.87, tilt: 0.43 },
  paladin: { center: new Vector3(-0.085, 0.155, -0.011), scale: 0.62, tilt: 0.64 },
  assassin: { center: new Vector3(-0.075, 0.167, -0.03), scale: 0.63, tilt: 0.82 },
  necromancer: { center: new Vector3(-0.011, 0.155, 0.016), scale: 0.62, tilt: 0.51 },
  druid: { center: new Vector3(0.027, 0.205, -0.055), scale: 0.62, tilt: 0.19 },
};

export function stageRingFit(name: string) {
  return ringFits[name] ?? ringFits.necromancer;
}

export function stageRingGrip(skeleton: Skeleton | undefined) {
  return skeleton?.bones.find(bone => bone.name === 'Grip_L' && bone.getParent()?.name === 'Elbow_L')
    ?.getTransformNode() ?? undefined;
}

export function seatStageRing(model: TransformNode, grip: TransformNode, fit: RingFit) {
  model.parent = grip;
  model.position.copyFrom(fit.center);
  model.scaling.setAll(fit.scale);
  model.rotationQuaternion = Quaternion.RotationAxis(Vector3.Forward(), fit.tilt)
    .multiply(Quaternion.RotationAxis(Vector3.Up(), Math.PI / 2));
}

export function stageRingCenter(grip: TransformNode, fit: RingFit) {
  return Vector3.TransformCoordinates(fit.center, grip.computeWorldMatrix(true));
}
