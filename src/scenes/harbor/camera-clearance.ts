import { Ray } from '@babylonjs/core/Culling/ray';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';

const NEAR_PLANE_HALF_WIDTH = 0.32;
const SURFACE_GAP = 0.25;
const PROBE_SIDES = [0, -1, 1] as const;

// Candidate meshes must be static while this probe is in use.
export function createHarborCameraProbe(scene: Scene, candidates: ReadonlySet<AbstractMesh>) {
  const ray = new Ray(Vector3.Zero(), Vector3.Zero());
  const arm = Vector3.Zero();
  const right = Vector3.Zero();
  const lastEye = Vector3.Zero();
  let fraction = 1;
  const canOcclude = (mesh: AbstractMesh) => candidates.has(mesh) && mesh.isEnabled() && mesh.isVisible;

  return (focus: Vector3, desiredEye: Vector3): number => {
    if (ray.origin.equals(focus) && lastEye.equals(desiredEye)) return fraction;
    ray.origin.copyFrom(focus);
    lastEye.copyFrom(desiredEye);
    desiredEye.subtractToRef(focus, arm);
    fraction = 1;
    if (arm.lengthSquared() === 0) return fraction;

    right.set(arm.z, 0, -arm.x).normalize().scaleInPlace(NEAR_PLANE_HALF_WIDTH);
    for (const side of PROBE_SIDES) {
      ray.direction.copyFrom(arm);
      right.scaleAndAddToRef(side, ray.direction);
      const length = ray.direction.length();
      ray.direction.scaleInPlace(1 / length);
      ray.length = length * fraction;
      const hit = scene.pickWithRay(ray, canOcclude);
      if (hit?.pickedPoint) fraction = Math.min(fraction, Math.max(0, hit.distance - SURFACE_GAP) / length);
    }
    return fraction;
  };
}
