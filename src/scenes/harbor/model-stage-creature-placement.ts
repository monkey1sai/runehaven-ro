import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { harborView } from './framing';
import perch from './model-stage-heron-perch.json';

interface PropPlacement {
  position: readonly [number, number, number];
  yaw: number;
  scale: number;
}

export const heronMooringAsset = perch.asset;
export const heronPerchFrames = perch.actionFrames;

export function heronPerchPlacement(placement: PropPlacement) {
  const yaw = placement.yaw + perch.relativeHeading;
  const cap = Vector3.TransformCoordinates(
    Vector3.FromArray(perch.cap).scaleInPlace(placement.scale), Matrix.RotationY(placement.yaw),
  ).addInPlace(Vector3.FromArray(placement.position));
  const contact = Vector3.TransformCoordinates(Vector3.FromArray(perch.birdLocalContact), Matrix.RotationY(yaw));
  return {
    position: cap.subtract(contact),
    yaw,
    cameraTarget: new Vector3(cap.x, harborView.targetHeight, cap.z),
    cameraHeading: perch.cameraHeadingDegrees,
  };
}

export function skeletonStagePlacement(phase: 'run' | 'action', origin: Vector3) {
  const position = origin.add(new Vector3(-0.65, 0, 0.14));
  const partnerPosition = phase === 'run'
    ? origin.add(new Vector3(0.78, 0, -0.22))
    : origin.add(new Vector3(0.64, 0, 0.12));
  const distance = partnerPosition.subtract(position);
  const yaw = Math.atan2(distance.x, distance.z);
  return {
    position, yaw, partnerPosition,
    partnerYaw: phase === 'run' ? yaw : yaw + Math.PI,
    cameraTarget: new Vector3(origin.x, harborView.targetHeight, origin.z),
  };
}
