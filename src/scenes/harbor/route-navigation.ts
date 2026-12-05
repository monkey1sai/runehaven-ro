import { DUMMY_CLEARANCE, MOVE_SPEED, moveOnGround, type GroundPoint } from './movement';

const EPSILON = 1e-8;
const YARD_EDGE = 5.68;
const GATE_START = 3.68;
const PLAYER_CLEARANCE = 0.27;

const road = [
  { z: GATE_START, center: 0, halfWidth: 0.95 },
  { z: 6, center: 0, halfWidth: 0.95 },
  { z: 9, center: 0, halfWidth: 2.2 },
  { z: 18, center: 0, halfWidth: 2.2 },
  { z: 24, center: 0, halfWidth: 3.5 },
  { z: 38, center: 12, halfWidth: 3.5 },
  { z: 68 - PLAYER_CLEARANCE, center: 12, halfWidth: 3.5 },
];

const obstacles = [
  { x: 0, z: 0, radius: DUMMY_CLEARANCE },
  { x: 1, z: 22, radius: 0.48 + PLAYER_CLEARANCE },
];

const difference = (to: GroundPoint, from: GroundPoint) => ({ x: to.x - from.x, z: to.z - from.z });
const along = (from: GroundPoint, vector: GroundPoint, scale: number) =>
  ({ x: from.x + vector.x * scale, z: from.z + vector.z * scale });
const dot = (a: GroundPoint, b: GroundPoint) => a.x * b.x + a.z * b.z;
const distance = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z);

// The yard and the continuous road share an opening at the old rear edge.
const boundary = [
  { x: -YARD_EDGE, z: -GATE_START },
  { x: YARD_EDGE, z: -GATE_START },
  { x: YARD_EDGE, z: GATE_START },
  ...road.map(({ z, center, halfWidth }) => ({ x: center + halfWidth - PLAYER_CLEARANCE, z })),
  ...road.map(({ z, center, halfWidth }) => ({ x: center - halfWidth + PLAYER_CLEARANCE, z })).reverse(),
  { x: -YARD_EDGE, z: GATE_START },
];

const edges = boundary.map((start, index) => {
  const end = boundary[(index + 1) % boundary.length];
  const length = distance(start, end);
  const tangent = { x: (end.x - start.x) / length, z: (end.z - start.z) / length };
  return { start, end, length, tangent, inward: { x: -tangent.z, z: tangent.x } };
});

function withinBoundary(point: GroundPoint): boolean {
  let inside = false;
  for (const { start, end, length, tangent, inward } of edges) {
    const relative = difference(point, start);
    const offset = dot(relative, tangent);
    if (Math.abs(dot(relative, inward)) < EPSILON && offset >= -EPSILON && offset <= length + EPSILON) return true;
    if ((start.z > point.z) !== (end.z > point.z) &&
        point.x < start.x + (end.x - start.x) * (point.z - start.z) / (end.z - start.z)) {
      inside = !inside;
    }
  }
  return inside;
}

function firstContact(from: GroundPoint, delta: GroundPoint) {
  let contact: { time: number; tangent: GroundPoint; round: boolean } | undefined;
  for (const { start, length, tangent, inward } of edges) {
    const velocity = dot(delta, inward);
    if (velocity >= -EPSILON) continue;
    const relative = difference(from, start);
    const time = -dot(relative, inward) / velocity;
    if (time < -EPSILON || time >= (contact?.time ?? 1) - EPSILON) continue;
    const offset = dot(relative, tangent) + time * dot(delta, tangent);
    if (offset < -EPSILON || offset > length + EPSILON) continue;
    // At a reentrant corner, an edge can end precisely where the next region opens.
    if ((offset <= EPSILON || offset >= length - EPSILON) &&
        withinBoundary(along(from, delta, time + Math.min(1e-4 / Math.hypot(delta.x, delta.z), (1 - time) / 2)))) continue;
    contact = { time: Math.max(0, time), tangent, round: false };
  }

  const speedSquared = dot(delta, delta);
  for (const obstacle of obstacles) {
    const relative = difference(from, obstacle);
    const approach = dot(relative, delta);
    const discriminant = approach ** 2 - speedSquared * (dot(relative, relative) - obstacle.radius ** 2);
    if (approach >= 0 || discriminant <= 0) continue;
    const time = (-approach - Math.sqrt(discriminant)) / speedSquared;
    if (time < -EPSILON || time >= (contact?.time ?? 1) - EPSILON) continue;
    const normal = along(relative, delta, time);
    contact = { time: Math.max(0, time), tangent: { x: -normal.z / obstacle.radius, z: normal.x / obstacle.radius }, round: true };
  }
  return contact;
}

export function harborRouteStep(from: GroundPoint, delta: GroundPoint): GroundPoint {
  if (!Number.isFinite(delta.x) || !Number.isFinite(delta.z)) return from;
  if (from.z <= GATE_START && from.z + delta.z <= GATE_START) return moveOnGround(from, delta);

  let point = from;
  let remaining = delta;
  for (let collision = 0; collision < 3; collision++) {
    const length = Math.hypot(remaining.x, remaining.z);
    if (length < EPSILON) break;
    const contact = firstContact(point, remaining);
    if (!contact) {
      const end = along(point, remaining, 1);
      return withinBoundary(end) ? end : point;
    }
    point = along(point, remaining, contact.time);
    const projection = dot(remaining, contact.tangent);
    // Keep moving around a trunk even when the input points almost at its center.
    const tangentDistance = contact.round ? Math.max(length * 0.55, Math.abs(projection)) * (projection < -EPSILON ? -1 : 1) : projection;
    const slide = tangentDistance * (1 - contact.time);
    remaining = { x: contact.tangent.x * slide, z: contact.tangent.z * slide };
  }
  return point;
}

export function stepHarborLocomotion(position: GroundPoint, rotation: { y: number }, dx: number, dz: number, step: number): boolean {
  const distance = Math.hypot(dx, dz);
  if (distance < 0.03) return false;
  const fraction = Math.min(1, step * MOVE_SPEED / distance);
  const next = harborRouteStep(position, { x: dx * fraction, z: dz * fraction });
  const moveX = next.x - position.x;
  const moveZ = next.z - position.z;
  if (Math.hypot(moveX, moveZ) <= 0.0001) return false;
  const turn = Math.atan2(moveX, moveZ) - rotation.y;
  rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, step * 15);
  position.x = next.x;
  position.z = next.z;
  return true;
}

function adjacentGround(pick: GroundPoint, from: GroundPoint): GroundPoint {
  let goal = pick;
  if (from.z <= GATE_START && pick.z > GATE_START && pick.z <= 4.8 && Math.abs(pick.x) > road[0].halfWidth) {
    // A click on the back of the courtyard wall should stop beside its visible face.
    goal = { x: Math.max(-YARD_EDGE, Math.min(YARD_EDGE, pick.x)), z: GATE_START };
  } else if (!withinBoundary(pick)) {
    let shortest = Infinity;
    for (const { start, tangent, length } of edges) {
      const offset = Math.max(0, Math.min(length, dot(difference(pick, start), tangent)));
      const point = along(start, tangent, offset);
      const gap = distance(point, pick);
      if (gap < shortest) {
        goal = point;
        shortest = gap;
      }
    }
  }
  for (const obstacle of obstacles) {
    if (distance(goal, obstacle) >= obstacle.radius) continue;
    const radial = difference(from, obstacle);
    return along(obstacle, radial, (obstacle.radius + 0.04) / Math.hypot(radial.x, radial.z));
  }
  return goal;
}

const waypoints = edges.map(({ start, inward }, index) => {
  const previous = edges[(index + edges.length - 1) % edges.length].inward;
  return along(start, { x: inward.x + previous.x, z: inward.z + previous.z }, 0.085);
});
for (const obstacle of obstacles) {
  // The regular octagon encloses the clearance circle even along its sides.
  const radius = obstacle.radius / Math.cos(Math.PI / 8) + 0.08;
  for (let side = 0; side < 8; side++) {
    const angle = side * Math.PI / 4;
    const point = along(obstacle, { x: Math.cos(angle), z: Math.sin(angle) }, radius);
    if (withinBoundary(point)) waypoints.push(point);
  }
}

export function harborClickPath(from: GroundPoint, pick: GroundPoint): GroundPoint[] {
  if (!Number.isFinite(pick.x) || !Number.isFinite(pick.z)) return [];
  const goal = adjacentGround(pick, from);
  if (!withinBoundary(goal)) return [];
  if (!firstContact(from, difference(goal, from))) return [goal];

  // Search the corners and obstacle bypass points only when a straight walk is blocked.
  const points = [from, goal, ...waypoints];
  const costs = points.map((_, index) => index === 0 ? 0 : Infinity);
  const previous = points.map(() => -1);
  const visited = points.map(() => false);
  for (let step = 0; step < points.length; step++) {
    let current = -1;
    for (let index = 0; index < points.length; index++) {
      if (!visited[index] && Number.isFinite(costs[index]) && (current === -1 || costs[index] < costs[current])) current = index;
    }
    if (current < 0) return [];
    if (current === 1) {
      const path = [];
      for (let index = current; index > 0; index = previous[index]) path.push(points[index]);
      return path.reverse();
    }
    visited[current] = true;
    for (let next = 1; next < points.length; next++) {
      const cost = costs[current] + distance(points[next], points[current]);
      if (visited[next] || cost >= costs[next] || firstContact(points[current], difference(points[next], points[current]))) continue;
      costs[next] = cost;
      previous[next] = current;
    }
  }
  return [];
}

export function routeLocation(point: GroundPoint): 'yard' | 'gate' | 'causeway' | 'mill' | 'ferry' {
  if (point.z <= GATE_START) return 'yard';
  if (point.z < 9) return 'gate';
  if (point.z < 28) return 'causeway';
  if (point.z < 56) return 'mill';
  return 'ferry';
}
