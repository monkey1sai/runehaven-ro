import { Ray } from '@babylonjs/core/Culling/ray';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';

const NEAR_PLANE_HALF_WIDTH = 0.32;
const MIN_CAMERA_ARM = 4;
const SURFACE_GAP = 0.25;
const PROBE_SIDES = [0, -1, 1] as const;

export function createHarborCameraProbe(scene: Scene, candidates: ReadonlySet<AbstractMesh>) {
  const ray = new Ray(Vector3.Zero(), Vector3.Zero());
  const arm = Vector3.Zero();
  const right = Vector3.Zero();
  const lastEye = Vector3.Zero();
  const hidden = new Map<AbstractMesh, { layerMask: number; isPickable: boolean }>();
  const nextHidden = new Set<AbstractMesh>();
  let fraction = 1;
  let lastGeometryRevision = 0;
  const canOcclude = (mesh: AbstractMesh) => candidates.has(mesh) && mesh.isEnabled() && mesh.isVisible
    && mesh.visibility > 0 && (mesh.layerMask !== 0 || hidden.has(mesh));

  function updateHiddenMeshes() {
    for (const [mesh, original] of hidden) {
      if (nextHidden.has(mesh)) continue;
      mesh.layerMask = original.layerMask;
      mesh.isPickable = original.isPickable;
      hidden.delete(mesh);
    }
    for (const mesh of nextHidden) {
      if (hidden.has(mesh)) continue;
      hidden.set(mesh, { layerMask: mesh.layerMask, isPickable: mesh.isPickable });
      // The camera omits this mesh while the explicit shadow render list still draws it.
      mesh.layerMask = 0;
      mesh.isPickable = false;
    }
  }

  scene.onDisposeObservable.addOnce(() => {
    nextHidden.clear();
    updateHiddenMeshes();
  });

  return (focus: Vector3, desiredEye: Vector3, geometryRevision = 0): number => {
    if (ray.origin.equals(focus) && lastEye.equals(desiredEye) && lastGeometryRevision === geometryRevision) return fraction;
    ray.origin.copyFrom(focus);
    lastEye.copyFrom(desiredEye);
    lastGeometryRevision = geometryRevision;
    desiredEye.subtractToRef(focus, arm);
    fraction = 1;
    nextHidden.clear();
    const armLength = arm.length();
    if (armLength > 0) {
      const minimumFraction = Math.min(1, MIN_CAMERA_ARM / armLength);
      right.set(arm.z, 0, -arm.x).normalize().scaleInPlace(NEAR_PLANE_HALF_WIDTH);
      for (const side of PROBE_SIDES) {
        ray.direction.copyFrom(arm);
        right.scaleAndAddToRef(side, ray.direction);
        const length = ray.direction.length();
        ray.direction.scaleInPlace(1 / length);
        ray.length = length * fraction;
        for (const hit of scene.multiPickWithRay(ray, canOcclude) ?? []) {
          if (!hit.pickedPoint || !hit.pickedMesh) continue;
          const clearFraction = (hit.distance - SURFACE_GAP) / length;
          if (clearFraction < minimumFraction) nextHidden.add(hit.pickedMesh);
          fraction = Math.min(fraction, Math.max(minimumFraction, clearFraction));
        }
      }
    }

    updateHiddenMeshes();
    return fraction;
  };
}
