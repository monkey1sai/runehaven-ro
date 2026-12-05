import meadow from '../../data/world/meadow-exploration.json';
import layout from '../../data/world/world-blockout.json';
import type { GroundPoint } from './movement';

export type Footprint = { minX: number; maxX: number; minZ: number; maxZ: number };
const clearance = layout.playerRadiusM;
const point = ([x, z]: number[]) => ({ x, z });
const boundary = meadow.boundary.map(point);
const edges = boundary.map((start, index) => {
  const end = boundary[(index + 1) % boundary.length];
  const length = Math.hypot(end.x - start.x, end.z - start.z);
  return { start, tangentX: (end.x - start.x) / length, tangentZ: (end.z - start.z) / length };
});
export const meadowEntrances = meadow.entrances.map(point);
const distance = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z);
const margin = ({ start, tangentX, tangentZ }: (typeof edges)[number], point: GroundPoint) =>
  tangentX * (point.z - start.z) - tangentZ * (point.x - start.x) - clearance;

export function inMeadow(point: GroundPoint) {
  return edges.every(edge => margin(edge, point) >= 0);
}

export function meadowBoundarySlide(from: GroundPoint, to: GroundPoint): GroundPoint | undefined {
  let wall: (typeof edges)[number] | undefined;
  let contact = Infinity;
  for (const edge of edges) {
    const before = margin(edge, from);
    const after = margin(edge, to);
    if (before < 0 || after >= 0) continue;
    const time = before / (before - after);
    if (time >= contact) continue;
    contact = time;
    wall = edge;
  }
  if (!wall) return;
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const slide = dx * wall.tangentX + dz * wall.tangentZ;
  return { x: from.x + wall.tangentX * slide, z: from.z + wall.tangentZ * slide };
}

function inside(p: GroundPoint, box: Footprint) {
  return p.x >= box.minX && p.x <= box.maxX && p.z >= box.minZ && p.z <= box.maxZ;
}

function intersectsBox(from: GroundPoint, to: GroundPoint, box: Footprint) {
  let start = 0;
  let end = 1;
  for (const [p, delta, min, max] of [
    [from.x, to.x - from.x, box.minX, box.maxX],
    [from.z, to.z - from.z, box.minZ, box.maxZ],
  ]) {
    if (delta === 0) {
      if (p < min || p > max) return false;
      continue;
    }
    const a = (min - p) / delta;
    const b = (max - p) / delta;
    start = Math.max(start, Math.min(a, b));
    end = Math.min(end, Math.max(a, b));
    if (start > end) return false;
  }
  return true;
}

export function createMeadowExploration(footprints: Footprint[]) {
  const obstacles = footprints.map(({ minX, minZ, maxX, maxZ }) => ({
    minX: minX - clearance, minZ: minZ - clearance,
    maxX: maxX + clearance, maxZ: maxZ + clearance,
  }));
  const blocked = (p: GroundPoint) => obstacles.some(obstacle => inside(p, obstacle));
  const clear = (from: GroundPoint, to: GroundPoint) =>
    !obstacles.some(obstacle => intersectsBox(from, to, obstacle));
  const cornerGap = 0.15;
  const corners = obstacles.flatMap(({ minX, minZ, maxX, maxZ }) =>
    [minX - cornerGap, maxX + cornerGap].flatMap(x =>
      [minZ - cornerGap, maxZ + cornerGap].map(z => ({ x, z }))))
    .filter(p => inMeadow(p) && !blocked(p));
  function nearestFree(goal: GroundPoint) {
    if (!blocked(goal)) return goal;
    const edges = obstacles.filter(obstacle => inside(goal, obstacle)).flatMap(obstacle => [
      { x: obstacle.minX - cornerGap, z: goal.z }, { x: obstacle.maxX + cornerGap, z: goal.z },
      { x: goal.x, z: obstacle.minZ - cornerGap }, { x: goal.x, z: obstacle.maxZ + cornerGap },
    ]);
    return [...edges, ...corners].filter(p => inMeadow(p) && !blocked(p))
      .sort((a, b) => distance(goal, a) - distance(goal, b))[0];
  }

  function path(from: GroundPoint, pick: GroundPoint): GroundPoint[] {
    const goal = nearestFree(pick);
    if (!goal || !inMeadow(from) || !inMeadow(goal) || blocked(from)) return [];
    if (clear(from, goal)) return [goal];

    // The meadow is convex, so only the solid footprints can block a straight link.
    const nodes = [from, goal, ...corners];
    const cost = nodes.map((_, index) => index === 0 ? 0 : Infinity);
    const previous = nodes.map(() => -1);
    const open = new Set(nodes.keys());
    while (open.size) {
      const best = [...open].reduce((a, b) => cost[a] <= cost[b] ? a : b);
      if (!Number.isFinite(cost[best])) return [];
      if (best === 1) {
        const result: GroundPoint[] = [];
        for (let index = best; index > 0; index = previous[index]) result.push(nodes[index]);
        return result.reverse();
      }
      open.delete(best);
      for (const next of open) {
        const total = cost[best] + distance(nodes[best], nodes[next]);
        if (total >= cost[next] || !clear(nodes[best], nodes[next])) continue;
        cost[next] = total;
        previous[next] = best;
      }
    }
    return [];
  }

  return { blocked, clear, path };
}

export type MeadowExploration = ReturnType<typeof createMeadowExploration>;
