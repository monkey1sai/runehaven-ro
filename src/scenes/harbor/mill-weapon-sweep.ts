import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { HarborJob } from './character-profile';

export type WeaponSweepJob = 'barbarian' | 'paladin';
export const hasWeaponSweep = (job: HarborJob): job is WeaponSweepJob =>
  job === 'barbarian' || job === 'paladin';

export type WeaponPose = { grip: Vector3; edge: Vector3 };
export type WeaponSampler = (() => WeaponPose | undefined) & {
  pose?: (facing: number, elapsedMs: number, windupMs: number) => (() => void) | undefined;
};

export function meleeActionSpeed(job: WeaponSweepJob, windupMs: number) {
  return (job === 'barbarian' ? 600 : 490) / windupMs;
}

export function weaponSweepSampler(root: TransformNode, job: WeaponSweepJob): WeaponSampler {
  const nodes = root.getChildTransformNodes();
  const grip = nodes.find(node => node.name === 'Grip_R');
  const variants = nodes.filter(node => /^Gear_(primary|alternate)$/.test(node.name) &&
    grip && node.isDescendantOf(grip)).flatMap(gear => {
    // The GLBs orient the shaft along local +Y. The axe bites on -X near the head.
    let edge: Vector3 | undefined;
    let workingMesh: ReturnType<TransformNode['getChildMeshes']>[number] | undefined;
    const meshes = gear.getChildMeshes().filter(mesh => mesh.getTotalVertices() > 0);
    for (const mesh of meshes) {
      const positions = mesh.getVerticesData('position');
      if (!positions) continue;
      const top = mesh.getBoundingInfo().boundingBox.maximum.y;
      const cut = job === 'barbarian' ? top * .65 : top - .0001;
      for (let i = 0; i < positions.length; i += 3) {
        const x = positions[i], y = positions[i + 1];
        if (y < cut) continue;
        if (!edge || (job === 'barbarian' ? x < edge.x : y > edge.y)) {
          edge = new Vector3(x, y, positions[i + 2]);
          workingMesh = mesh;
        }
      }
    }
    return edge && workingMesh ? [{ gear, mesh: workingMesh, edge }] : [];
  });
  const sample: WeaponSampler = () => {
    const variant = variants.find(item => item.gear.isEnabled());
    if (!variant || !grip) return;
    grip.computeWorldMatrix(true);
    return {
      grip: grip.getAbsolutePosition().clone(),
      edge: Vector3.TransformCoordinates(variant.edge, variant.mesh.computeWorldMatrix(true)),
    };
  };
  sample.pose = (facing, elapsedMs, windupMs) => {
    if (!grip) return;
    const phase = elapsedMs - windupMs;
    const raw = (phase < 0 ? 1 + phase / 210 : 1 - phase / 105);
    if (raw <= 0) return;
    const weight = raw * raw * (3 - 2 * raw);
    const offset = phase < 0 ? -phase / 210 : -phase / 105;
    const turn = facing + offset * (job === 'barbarian' ? 1.10 : .38);
    const elevation = (job === 'barbarian' ? -.20 : -.28) + (phase < 0 ? .68 * offset : .20 * offset);
    const intended = new Vector3(Math.sin(turn), elevation, Math.cos(turn));
    const elbow = grip.parent as TransformNode | null;
    const shoulder = elbow?.parent as TransformNode | null;
    const restore: Array<() => void> = [];
    for (const [joint, limit] of [[shoulder, .30], [elbow, .51], [grip, 1.15]] as const) {
      const original = joint?.rotationQuaternion;
      const parent = joint?.parent as TransformNode | null;
      const current = sample();
      if (!joint || !original || !parent || !current) continue;
      const worldToParent = Matrix.Invert(parent.computeWorldMatrix(true));
      const before = Vector3.TransformNormal(current.edge.subtract(current.grip), worldToParent).normalize();
      const wanted = Vector3.TransformNormal(intended, worldToParent).normalize();
      const delta = Quaternion.FromUnitVectorsToRef(before, wanted, new Quaternion());
      const angle = 2 * Math.acos(Math.min(1, Math.abs(delta.w)));
      if (angle < .001) continue;
      const fraction = weight * Math.min(1, limit / angle);
      joint.rotationQuaternion = Quaternion.Slerp(Quaternion.Identity(), delta, fraction).multiply(original);
      restore.push(() => { joint.rotationQuaternion = original; });
    }
    return () => { for (const undo of restore) undo(); };
  };
  return sample;
}

// Coordinates of the leading edge in the converted Babylon GLBs.
const arc = {
  barbarian: { edge: new Vector3(.92, .034, .80), tangent: new Vector3(.66, 0, -.75), scale: .72 },
  paladin: { edge: new Vector3(0, -.22, 1.30), tangent: new Vector3(0, -.12, .22), scale: 1 },
} satisfies Record<WeaponSweepJob, { edge: Vector3; tangent: Vector3; scale: number }>;

function sweepBasis(radius: Vector3, velocity: Vector3) {
  const z = radius.normalizeToNew();
  const normal = Vector3.Cross(z, velocity);
  if (normal.lengthSquared() < 1e-8) return;
  const y = normal.normalize();
  const x = Vector3.Cross(y, z);
  return Quaternion.RotationQuaternionFromAxis(x, y, z);
}

export function alignWeaponSweep(job: WeaponSweepJob, current: WeaponPose, velocity: Vector3) {
  const reference = arc[job];
  const original = sweepBasis(reference.edge, reference.tangent)!;
  const next = sweepBasis(current.edge.subtract(current.grip), velocity);
  if (!next) return;
  const rotation = next.multiply(original.conjugate());
  const anchor = Vector3.Zero();
  reference.edge.rotateByQuaternionToRef(rotation, anchor);
  return { rotation, position: current.edge.subtract(anchor.scaleInPlace(reference.scale)), scale: reference.scale };
}

export function weaponSweepEdge(job: WeaponSweepJob, effect: TransformNode) {
  return Vector3.TransformCoordinates(arc[job].edge, effect.computeWorldMatrix(true));
}
