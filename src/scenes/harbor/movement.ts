export type GroundPoint = { x: number; z: number };

export const MOVE_SPEED = 3.65;
export const DUMMY_CLEARANCE = 1.02;
const WALKABLE_X = 5.68;
const WALKABLE_Z = 3.68;
const EPSILON = 1e-8;
const STEP_MS = 1000 / 120;
const SUSPENSION_GAP_MS = 1_500;

export class HarborMovementClock {
  private previousMs?: number;
  private restMs = 0;

  reset(): void {
    this.previousMs = undefined;
    this.restMs = 0;
  }

  advance(nowMs: number, tick: (seconds: number) => void): void {
    const elapsedMs = nowMs - (this.previousMs ?? nowMs);
    this.previousMs = nowMs;
    if (elapsedMs > SUSPENSION_GAP_MS) {
      this.restMs = 0;
      return;
    }
    this.restMs += elapsedMs;
    while (this.restMs + EPSILON >= STEP_MS) {
      this.restMs = Math.max(0, this.restMs - STEP_MS);
      tick(STEP_MS / 1000);
    }
  }
}

function insideCourtyard(point: GroundPoint): GroundPoint {
  return {
    x: Math.max(-WALKABLE_X, Math.min(WALKABLE_X, point.x)),
    z: Math.max(-WALKABLE_Z, Math.min(WALKABLE_Z, point.z)),
  };
}

export function reachableGround(point: GroundPoint, from: GroundPoint): GroundPoint {
  const target = insideCourtyard(point);
  if (Math.hypot(target.x, target.z) > DUMMY_CLEARANCE) return target;
  const radial = Math.hypot(target.x, target.z) > EPSILON ? target : from;
  const scale = (DUMMY_CLEARANCE + 0.04) / Math.hypot(radial.x, radial.z);
  return { x: radial.x * scale, z: radial.z * scale };
}

export function moveOnGround(from: GroundPoint, delta: GroundPoint): GroundPoint {
  const next = insideCourtyard({ x: from.x + delta.x, z: from.z + delta.z });
  const dx = next.x - from.x;
  const dz = next.z - from.z;
  const distanceSquared = dx * dx + dz * dz;
  const approach = from.x * dx + from.z * dz;
  if (distanceSquared < EPSILON || approach >= 0) return next;

  // Sweep the travel segment up to its first contact; its remainder slides along the tangent.
  const clearanceSquared = from.x ** 2 + from.z ** 2 - DUMMY_CLEARANCE ** 2;
  const discriminant = approach ** 2 - distanceSquared * clearanceSquared;
  if (discriminant <= 0) return next;
  const contact = Math.max(0, (-approach - Math.sqrt(discriminant)) / distanceSquared);
  if (contact >= 1) return next;

  const hitX = from.x + contact * dx;
  const hitZ = from.z + contact * dz;
  const tangentX = -hitZ / DUMMY_CLEARANCE;
  const tangentZ = hitX / DUMMY_CLEARANCE;
  const tangentDistance = dx * tangentX + dz * tangentZ;
  // A head-on input has no preferred tangent, so take a consistent side to clear the dummy.
  const slide = (Math.abs(tangentDistance) < EPSILON ? Math.sqrt(distanceSquared) : tangentDistance) * (1 - contact);
  return insideCourtyard({ x: hitX + tangentX * slide, z: hitZ + tangentZ * slide });
}
