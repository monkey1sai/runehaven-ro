import layout from '../../data/world/world-blockout.json';
import { continentRoadStepM, type ContinentSurface } from './continent-surface';
import { MOVE_SPEED, type GroundPoint } from './movement';
import type { loadContinentPort } from './continent-port';
import { blockoutClickPath, closestBlockoutRoad } from './world-blockout-navigation';

const distance = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z);
const withinRoad = (road: ReturnType<typeof closestBlockoutRoad>) => road.gap <= road.width - layout.playerRadiusM;

type Platforms = Awaited<ReturnType<typeof loadContinentPort>>['platforms'];

export function createContinentNavigation(surface: ContinentSurface, platforms: Platforms = []) {
  const platformAt = ({ x, z }: GroundPoint) => platforms.find(({ bounds: b }) =>
    x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ);
  const onRoad = (p: GroundPoint) => withinRoad(closestBlockoutRoad(p));
  function atGrade(p: GroundPoint) {
    const road = closestBlockoutRoad(p);
    const height = surface.heightAt(p);
    return withinRoad(road) && height != null && Math.abs(height - road.height) <= continentRoadStepM && surface.contains(p);
  }

  // Road waypoints remain metre-accurate over bridges. A land path can join
  // them only where the same character can step between both surfaces.
  const entrances: (GroundPoint & { height: number })[] = [];
  const roadBands = new Set<string>();
  const band = (x: number, z: number) => Math.floor(x / 32) + ',' + Math.floor(z / 32);
  for (const line of Object.values(layout.sections)) {
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [bx, bz] = line[i];
      const ticks = Math.ceil(Math.hypot(bx - ax, bz - az) / 5);
      for (let t = 0; t <= ticks; t++) {
        const p = { x: ax + (bx - ax) * t / ticks, z: az + (bz - az) * t / ticks };
        if (atGrade(p)) entrances.push({ ...p, height: closestBlockoutRoad(p).height });
        const radius = Math.max(line[i - 1][2], line[i][2]) + 5;
        for (const dx of [-radius, 0, radius]) {
          for (const dz of [-radius, 0, radius]) roadBands.add(band(p.x + dx, p.z + dz));
        }
      }
    }
  }

  // A dry hillside can pass underneath an elevated road. Check the verge on
  // each proposed path segment, including shortcuts made by A* smoothing.
  function vergeClear(from: GroundPoint, to: GroundPoint) {
    const n = Math.max(1, Math.ceil(distance(from, to)));
    for (let i = 0; i <= n; i++) {
      const x = from.x + (to.x - from.x) * i / n, z = from.z + (to.z - from.z) * i / n;
      if (!roadBands.has(band(x, z))) continue;
      const p = { x, z }, road = closestBlockoutRoad(p);
      if (Math.abs(road.gap - road.width + layout.playerRadiusM) > 1) continue;
      if (Math.abs(road.height - (surface.heightAt(p) ?? -Infinity)) > continentRoadStepM - 0.05) return false;
    }
    return true;
  }
  const clearField = (a: GroundPoint, b: GroundPoint) => surface.canMove(a, b) && vergeClear(a, b);

  function toRoad(p: GroundPoint): GroundPoint[] {
    if (onRoad(p)) return [p];
    const platform = platformAt(p);
    if (platform && surface.clear(p, platform.anchor)) return [p, platform.anchor];
    const component = surface.componentAt(p);
    if (component < 0) return [];
    const sorted = entrances.filter(entry => surface.componentAt(entry) === component)
      .sort((a, b) => distance(a, p) - distance(b, p));
    for (const entry of sorted) {
      const route = surface.path(p, entry, clearField);
      if (route.length && distance(route[route.length - 1], entry) < 0.01) return route;
    }
    return [];
  }

  function path(from: GroundPoint, to: GroundPoint, atlas = false) {
    if (!atlas && !onRoad(to) && !platformAt(to)) {
      const target = surface.projectTarget(to);
      if (!target) return [];
      to = target;
    }
    const firstDeck = platformAt(from);
    if (firstDeck && firstDeck === platformAt(to) && surface.clear(from, to)) return [to];
    if (!atlas && canTraverse(from, to)) return [to];
    if (!atlas && !(onRoad(from) && onRoad(to))) {
      const fieldPath = surface.path(from, to, clearField);
      if (fieldPath.length) return fieldPath;
    }
    const first = toRoad(from);
    const last = toRoad(to);
    if (!first.length || !last.length) return [];
    const trunk = blockoutClickPath(first[first.length - 1], last[last.length - 1], true);
    if (!trunk.length) return [];
    return [...first, ...trunk, ...last.reverse(), to];
  }

  function clear(a: GroundPoint, b: GroundPoint) {
    if (!surface.clear(a, b)) return false;
    const aRoad = onRoad(a), bRoad = onRoad(b);
    if (aRoad && bRoad) return true;
    const aDeck = platformAt(a), bDeck = platformAt(b);
    if ((aDeck && (aDeck === bDeck || bRoad)) || (bDeck && aRoad)) return true;
    if (!surface.canMove(a, b)) return false;
    if (aRoad !== bRoad) return atGrade(aRoad ? a : b);
    return true;
  }

  function step(from: GroundPoint, route: GroundPoint[], direction: GroundPoint, seconds: number) {
    while (route.length && distance(route[0], from) < 0.01) route.shift();
    const target = route[0];
    const dx = target ? target.x - from.x : direction.x;
    const dz = target ? target.z - from.z : direction.z;
    const length = Math.hypot(dx, dz);
    if (!length) return from;
    const stride = MOVE_SPEED * seconds / length;
    const factor = target ? Math.min(1, stride) : stride;
    const goal = { x: from.x + dx * factor, z: from.z + dz * factor };
    if (clear(from, goal)) return goal;
    const slides = [{ x: goal.x, z: from.z }, { x: from.x, z: goal.z }];
    if (Math.abs(dz) > Math.abs(dx)) slides.reverse();
    for (const slide of slides) {
      if (distance(from, slide) > 0.00001 && clear(from, slide)) return slide;
    }
    // An obstruction can invalidate a route after a click on its boundary.
    if (target) route.length = 0;
    return from;
  }
  function heightAt(p: GroundPoint) {
    const platform = platformAt(p);
    if (platform) return platform.height;
    const road = closestBlockoutRoad(p);
    return withinRoad(road) ? road.height : surface.heightAt(p) ?? road.height;
  }
  // Survey the mainland alone. A cell touching any road is useful as a
  // connection, but its area is omitted to avoid counting the separate deck.
  const widestRoad = Math.max(...Object.values(layout.sections).flat().map(point => point[2]));
  function measureFrom(access: GroundPoint & { height: number }) {
    return surface.measure([access], {
      pass: vergeClear,
      count: (p, halfDiagonal) => closestBlockoutRoad(p).gap > widestRoad + halfDiagonal &&
        platforms.every(({ bounds: b }) => p.x < b.minX - halfDiagonal || p.x > b.maxX + halfDiagonal ||
          p.z < b.minZ - halfDiagonal || p.z > b.maxZ + halfDiagonal),
    });
  }
  function canTraverse(from: GroundPoint, to: GroundPoint) {
    const steps = Math.max(1, Math.ceil(distance(from, to)));
    let previous = from;
    for (let i = 1; i <= steps; i++) {
      const point = { x: from.x + (to.x - from.x) * i / steps, z: from.z + (to.z - from.z) * i / steps };
      if (!clear(previous, point)) return false;
      previous = point;
    }
    return true;
  }
  return { step, path, heightAt, measureFrom, canTraverse };
}
