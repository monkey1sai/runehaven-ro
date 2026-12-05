import layout from '../../data/world/world-blockout.json';
import { inMeadow, meadowBoundarySlide, meadowEntrances, type MeadowExploration } from './meadow-exploration';
import { MOVE_SPEED, type GroundPoint } from './movement';

function roadPoint([x, z, width, height]: number[]) {
  return { x, z, width, height };
}

function routeSection(points: number[][]) {
  return points.slice(1).map((point, index) => {
    const a = roadPoint(points[index]);
    const b = roadPoint(point);
    return { a, b, length: Math.hypot(b.x - a.x, b.z - a.z) };
  });
}

const sections = {
  harbor: routeSection(layout.sections.harbor),
  valley: routeSection(layout.sections.valley),
  dock: routeSection(layout.sections.dock),
  mine: routeSection(layout.sections.mine),
  ridge: routeSection(layout.sections.ridge),
};
const centerLines = Object.values(sections).flat();
const distance = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z);
const pointKey = ({ x, z }: GroundPoint) => x + ',' + z;
const points = new Map(centerLines.flatMap(({ a, b }) => [[pointKey(a), a], [pointKey(b), b]] as const));

export const blockoutStart: GroundPoint = sections.harbor[0].a;

export function blockoutLength(itinerary: keyof typeof layout.itineraries) {
  return layout.itineraries[itinerary].reduce((total, name) =>
    total + sections[name as keyof typeof sections].reduce((sum, edge) => sum + edge.length, 0), 0);
}

function project(point: GroundPoint, edge: (typeof centerLines)[number]) {
  const { a, b, length } = edge;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const fraction = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / length ** 2));
  const center = { x: a.x + dx * fraction, z: a.z + dz * fraction };
  return {
    edge, fraction, center, gap: distance(center, point),
    height: a.height + (b.height - a.height) * fraction,
    width: a.width + (b.width - a.width) * fraction,
  };
}

export function closestBlockoutRoad(point: GroundPoint) {
  let closest = project(point, centerLines[0]);
  for (const edge of centerLines) {
    const projection = project(point, edge);
    if (projection.gap < closest.gap) closest = projection;
  }
  return closest;
}

export function confineToBlockoutRoad(point: GroundPoint): GroundPoint {
  const { gap, center, width } = closestBlockoutRoad(point);
  const available = width - layout.playerRadiusM;
  if (gap <= available) return point;
  return {
    x: center.x + (point.x - center.x) * available / gap,
    z: center.z + (point.z - center.z) * available / gap,
  };
}

export function walkBlockoutStep(
  from: GroundPoint, path: GroundPoint[], direction: GroundPoint, seconds: number,
  meadow?: MeadowExploration,
): GroundPoint {
  while (path.length && distance(path[0], from) < 0.01) path.shift();
  const target = path[0];
  const dx = target ? target.x - from.x : direction.x;
  const dz = target ? target.z - from.z : direction.z;
  const length = Math.hypot(dx, dz);
  if (!length) return from;
  const stride = MOVE_SPEED * seconds / length;
  const fraction = target ? Math.min(1, stride) : stride;
  const destination = { x: from.x + dx * fraction, z: from.z + dz * fraction };
  if (!meadow || !(inMeadow(from) || inMeadow(destination))) return confineToBlockoutRoad(destination);
  const accepts = (point: GroundPoint) =>
    (inMeadow(point) || distance(point, confineToBlockoutRoad(point)) < 0.001) && meadow.clear(from, point);
  if (accepts(destination)) return destination;
  if (inMeadow(from) && !inMeadow(destination)) {
    const slide = meadowBoundarySlide(from, destination);
    if (slide && accepts(slide)) return slide;
  }
  const slides = [{ x: from.x, z: destination.z }, { x: destination.x, z: from.z }];
  slides.sort((a, b) => distance(b, from) - distance(a, from));
  return slides.find(accepts) ?? from;
}

function roadClickPath(from: GroundPoint, target: GroundPoint, mapView: boolean): GroundPoint[] {
  const source = closestBlockoutRoad(from);
  const goal = closestBlockoutRoad(target);
  if (goal.gap > goal.width + (mapView ? 40 : 2)) return [];
  if (source.edge === goal.edge) return [source.center, goal.center];

  const startA = pointKey(source.edge.a);
  const startB = pointKey(source.edge.b);
  const costs = new Map([[startA, source.fraction * source.edge.length], [startB, (1 - source.fraction) * source.edge.length]]);
  const predecessors = new Map<string, string>();
  const remaining = new Set(points.keys());

  while (remaining.size) {
    let best: string | undefined;
    let bestCost = Infinity;
    for (const candidate of remaining) {
      const cost = costs.get(candidate) ?? Infinity;
      if (cost < bestCost) {
        best = candidate;
        bestCost = cost;
      }
    }
    if (!best) break;
    remaining.delete(best);
    for (const edge of centerLines) {
      const a = pointKey(edge.a);
      const b = pointKey(edge.b);
      const next = a === best ? b : b === best ? a : undefined;
      if (!next || !remaining.has(next) || bestCost + edge.length >= (costs.get(next) ?? Infinity)) continue;
      costs.set(next, bestCost + edge.length);
      predecessors.set(next, best);
    }
  }

  const goalA = pointKey(goal.edge.a);
  const goalB = pointKey(goal.edge.b);
  const viaA = (costs.get(goalA) ?? Infinity) + goal.fraction * goal.edge.length;
  const viaB = (costs.get(goalB) ?? Infinity) + (1 - goal.fraction) * goal.edge.length;
  if (!Number.isFinite(Math.min(viaA, viaB))) return [];

  const waypoints: GroundPoint[] = [goal.center];
  let current: string | undefined = viaA <= viaB ? goalA : goalB;
  while (current) {
    waypoints.push(points.get(current)!);
    current = predecessors.get(current);
  }
  waypoints.push(source.center);
  return waypoints.reverse();
}

export function blockoutClickPath(
  from: GroundPoint, target: GroundPoint, mapView: boolean, meadow?: MeadowExploration,
): GroundPoint[] {
  if (!meadow) return roadClickPath(from, target, mapView);
  const explore = !mapView && inMeadow(target);
  const canStartOnRoad = distance(from, confineToBlockoutRoad(from)) < 0.001;
  if (!explore && canStartOnRoad) return roadClickPath(from, target, mapView);
  if (explore && inMeadow(from)) return meadow.path(from, target);
  let shortest: GroundPoint[] = [];
  let bestLength = Infinity;
  for (const access of meadowEntrances) {
    const first = explore ? roadClickPath(from, access, false) : meadow.path(from, access);
    const second = explore ? meadow.path(access, target) : roadClickPath(access, target, mapView);
    if (!first.length || !second.length) continue;
    const route = [...first, ...second];
    const length = route.reduce((total, step, index) => total + distance(step, route[index - 1] ?? from), 0);
    if (length >= bestLength) continue;
    shortest = route;
    bestLength = length;
  }
  return shortest;
}
