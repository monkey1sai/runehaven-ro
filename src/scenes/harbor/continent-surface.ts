import terrain from '../../data/world/continent-surface.json';
import layout from '../../data/world/world-blockout.json';
import type { GroundPoint } from './movement';

export type ContinentBox = readonly [minX: number, minZ: number, maxX: number, maxZ: number];
export type ContinentSurface = ReturnType<typeof createContinentSurface>;

const { origin: [minX, minZ], step, columns, rows, heights, cells, waterLevel, harborTide, regions } = terrain;
const playerRadius = layout.playerRadiusM;
const vertexStride = columns + 1;
const surfaceSize = columns * rows;
const maxSlope = 0.6;
const beachClearanceM = 0.3;
const harborTideClearanceM = 0.05;
export const continentRoadStepM = 0.55;

const indexAt = (col: number, row: number) => col >= 0 && col < columns && row >= 0 && row < rows
  ? row * columns + col
  : -1;
const columnAt = (x: number) => Math.floor((x - minX) / step);
const rowAt = (z: number) => Math.floor((z - minZ) / step);
const pointIndex = ({ x, z }: GroundPoint) => indexAt(columnAt(x), rowAt(z));
const center = (index: number): GroundPoint => ({
  x: minX + (index % columns + 0.5) * step,
  z: minZ + (Math.floor(index / columns) + 0.5) * step,
});
const distance = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z);
const offsets = [-1, 0, 1];

function corners(col: number, row: number) {
  const vertex = row * vertexStride + col;
  return [heights[vertex], heights[vertex + 1], heights[vertex + vertexStride], heights[vertex + vertexStride + 1]];
}

function triangleHeight([sw, se, nw, ne]: number[], u: number, v: number) {
  // Blender's terrain uses the same SW–NE diagonal.
  return u >= v ? sw + u * (se - sw) + v * (ne - se) : sw + v * (nw - sw) + u * (ne - nw);
}

export function continentHeightAt(point: GroundPoint): number | undefined {
  const col = columnAt(point.x);
  const row = rowAt(point.z);
  if (indexAt(col, row) < 0 || cells[row]?.[col] === '0') return undefined;
  const u = (point.x - minX) / step - col;
  const v = (point.z - minZ) / step - row;
  return triangleHeight(corners(col, row), u, v);
}

function overlapsHarborWater(col: number, row: number, vertices: number[]) {
  const [left, bottom, right, top] = harborTide.bounds;
  const x = minX + col * step;
  const z = minZ + row * step;
  const u0 = Math.max(0, (left - x) / step);
  const u1 = Math.min(1, (right - x) / step);
  const v0 = Math.max(0, (bottom - z) / step);
  const v1 = Math.min(1, (top - z) / step);
  if (u0 > u1 || v0 > v1) return false;
  const sampled = [[u0, v0], [u1, v0], [u0, v1], [u1, v1]];
  const diagonalStart = Math.max(u0, v0);
  const diagonalEnd = Math.min(u1, v1);
  if (diagonalStart <= diagonalEnd) sampled.push([diagonalStart, diagonalStart], [diagonalEnd, diagonalEnd]);
  return sampled.some(([u, v]) => triangleHeight(vertices, u, v) <= harborTide.level + harborTideClearanceM);
}

const enum Cell { Outside, Water, Slope, Ground }
const geology = Uint8Array.from({ length: surfaceSize }, (_, index) => {
  const col = index % columns;
  const row = Math.floor(index / columns);
  if (cells[row][col] === '0') return Cell.Outside;
  const vertices = corners(col, row);
  const [sw, se, nw, ne] = vertices;
  if (Math.min(...vertices) < waterLevel + beachClearanceM || overlapsHarborWater(col, row, vertices)) return Cell.Water;
  const slope = Math.max(Math.hypot(se - sw, ne - se), Math.hypot(ne - nw, nw - sw)) / step;
  return slope > maxSlope ? Cell.Slope : Cell.Ground;
});

// Land connectivity is a cheap rejection filter before routing around smaller solids.
const landComponents = new Int32Array(surfaceSize).fill(-1);
for (let start = 0; start < surfaceSize; start++) {
  if (geology[start] !== Cell.Ground || landComponents[start] >= 0) continue;
  const queue = [start];
  landComponents[start] = start;
  for (let i = 0; i < queue.length; i++) {
    const index = queue[i];
    const col = index % columns;
    const row = Math.floor(index / columns);
    for (const candidate of [indexAt(col - 1, row), indexAt(col + 1, row), indexAt(col, row - 1), indexAt(col, row + 1)]) {
      if (geology[candidate] !== Cell.Ground || landComponents[candidate] >= 0) continue;
      landComponents[candidate] = start;
      queue.push(candidate);
    }
  }
}

function everyCrossedCell(from: GroundPoint, to: GroundPoint, accepts: (col: number, row: number) => boolean) {
  let col = columnAt(from.x);
  let row = rowAt(from.z);
  const lastCol = columnAt(to.x);
  const lastRow = rowAt(to.z);
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const sx = Math.sign(dx);
  const sz = Math.sign(dz);
  const nextX = () => (minX + (col + (sx > 0 ? 1 : 0)) * step - from.x) / dx;
  const nextZ = () => (minZ + (row + (sz > 0 ? 1 : 0)) * step - from.z) / dz;

  while (accepts(col, row)) {
    if (col === lastCol && row === lastRow) return true;
    const tx = col === lastCol ? Infinity : nextX();
    const tz = row === lastRow ? Infinity : nextZ();
    if (Math.abs(tx - tz) < 1e-10) {
      if (!accepts(col + sx, row) || !accepts(col, row + sz)) return false;
      col += sx;
      row += sz;
    } else if (tx < tz) col += sx;
    else row += sz;
  }
  return false;
}

function intersects(from: GroundPoint, to: GroundPoint, [left, bottom, right, top]: ContinentBox) {
  let enter = 0;
  let leave = 1;
  for (const [start, end, min, max] of [[from.x, to.x, left, right], [from.z, to.z, bottom, top]]) {
    const delta = end - start;
    if (!delta) {
      if (start < min || start > max) return false;
      continue;
    }
    const a = (min - start) / delta;
    const b = (max - start) / delta;
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
    if (enter > leave) return false;
  }
  return true;
}

const roadSamples = Object.values(layout.sections).flatMap(section => section.slice(1).flatMap((end, index) => {
  const start = section[index];
  const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
  const points = Math.ceil(length / 4);
  return Array.from({ length: points + 1 }, (_, i) => ({
    x: start[0] + (end[0] - start[0]) * i / points,
    z: start[1] + (end[1] - start[1]) * i / points,
    height: start[3] + (end[3] - start[3]) * i / points,
  }));
}));

export function createContinentSurface(blockers: readonly ContinentBox[] = []) {
  const boxes = new Map<number, ContinentBox[]>();
  for (const [minBoxX, minBoxZ, maxBoxX, maxBoxZ] of [...terrain.blockers as ContinentBox[], ...blockers]) {
    const box: ContinentBox = [minBoxX - playerRadius, minBoxZ - playerRadius, maxBoxX + playerRadius, maxBoxZ + playerRadius];
    for (let z = Math.max(0, rowAt(box[1])); z <= Math.min(rows - 1, rowAt(box[3])); z++) {
      for (let x = Math.max(0, columnAt(box[0])); x <= Math.min(columns - 1, columnAt(box[2])); x++) {
        const index = indexAt(x, z);
        const occupants = boxes.get(index);
        if (occupants) occupants.push(box);
        else boxes.set(index, [box]);
      }
    }
  }

  const clear = (from: GroundPoint, to: GroundPoint) => Number.isFinite(from.x + from.z + to.x + to.z)
    && everyCrossedCell(from, to, (col, row) =>
      !(boxes.get(indexAt(col, row)) ?? []).some(box => intersects(from, to, box)));

  const drySegment = (from: GroundPoint, to: GroundPoint) => {
    for (const dx of [-playerRadius, playerRadius]) {
      for (const dz of [-playerRadius, playerRadius]) {
        if (!everyCrossedCell({ x: from.x + dx, z: from.z + dz }, { x: to.x + dx, z: to.z + dz },
          (col, row) => geology[indexAt(col, row)] === Cell.Ground)) return false;
      }
    }
    return true;
  };

  const canMove = (from: GroundPoint, to: GroundPoint) => Number.isFinite(from.x + from.z + to.x + to.z)
    && drySegment(from, to) && clear(from, to);
  const contains = (point: GroundPoint) => canMove(point, point);
  const componentAt = (point: GroundPoint) => contains(point) ? landComponents[pointIndex(point)] : -1;

  function projectTarget(target: GroundPoint) {
    if (contains(target)) return target;
    const options: GroundPoint[] = [];
    const col = columnAt(target.x);
    const row = rowAt(target.z);
    for (const ox of [-2, -1, 0, 1, 2]) {
      for (const oz of [-2, -1, 0, 1, 2]) {
        const index = indexAt(col + ox, row + oz);
        if (geology[index] !== Cell.Ground) continue;
        options.push(center(index));
        for (const [a, b, c, d] of boxes.get(index) ?? []) {
          const x = Math.max(a - 0.001, Math.min(c + 0.001, target.x));
          const z = Math.max(b - 0.001, Math.min(d + 0.001, target.z));
          options.push({ x: a - 0.001, z }, { x: c + 0.001, z }, { x, z: b - 0.001 }, { x, z: d + 0.001 });
        }
      }
    }
    return options.filter(contains).sort((a, b) => distance(a, target) - distance(b, target))[0];
  }

  function measure(accesses: readonly (GroundPoint & { height: number })[] = roadSamples, evidence?: {
    pass(from: GroundPoint, to: GroundPoint): boolean;
    count(center: GroundPoint, halfDiagonal: number): boolean;
  }) {
    const safe = new Uint8Array(surfaceSize);
    const rejectedCells = { outside: 0, water: 0, slope: 0, clearance: 0, obstacles: 0, disconnected: 0, roads: 0 };
    for (let index = 0; index < surfaceSize; index++) {
      if (geology[index] === Cell.Outside) { rejectedCells.outside++; continue; }
      if (geology[index] === Cell.Water) { rejectedCells.water++; continue; }
      if (geology[index] === Cell.Slope) { rejectedCells.slope++; continue; }
      const col = index % columns;
      const row = Math.floor(index / columns);
      // A complete player's footprint must fit even at the outer edge of the counted cell.
      if (!offsets.every(dx => offsets.every(dz => geology[indexAt(col + dx, row + dz)] === Cell.Ground))) {
        rejectedCells.clearance++;
        continue;
      }
      if (boxes.has(index)) { rejectedCells.obstacles++; continue; }
      safe[index] = 1;
    }

    const queue: number[] = [];
    const admit = (index: number, from: GroundPoint) => {
      if (safe[index] !== 1 || (evidence && !evidence.pass(from, center(index)))) return;
      safe[index] = 2;
      queue.push(index);
    };
    for (const point of accesses) {
      const height = continentHeightAt(point);
      if (height === undefined || Math.abs(height - point.height) > continentRoadStepM || !contains(point)) continue;
      for (const dx of offsets) {
        for (const dz of offsets) {
          const index = indexAt(columnAt(point.x) + dx, rowAt(point.z) + dz);
          if (safe[index] === 1 && canMove(point, center(index))) admit(index, point);
        }
      }
    }
    const entryCells = queue.length;
    const byRegionM2 = Object.fromEntries(regions.map(id => [id, 0]));
    for (let i = 0; i < queue.length; i++) {
      const index = queue[i];
      const col = index % columns;
      const row = Math.floor(index / columns);
      const here = center(index);
      if (!evidence || evidence.count(here, step / Math.SQRT2)) byRegionM2[regions[Number(cells[row][col]) - 1]] += step * step;
      else rejectedCells.roads++;
      admit(indexAt(col - 1, row), here);
      admit(indexAt(col + 1, row), here);
      admit(indexAt(col, row - 1), here);
      admit(indexAt(col, row + 1), here);
    }
    rejectedCells.disconnected = safe.reduce((count, cell) => count + (cell === 1 ? 1 : 0), 0);
    const counted = queue.length - rejectedCells.roads;
    return { stepM: step, rows, columns, entryCells, cells: counted, lowerBoundM2: counted * step * step, byRegionM2, rejectedCells };
  }

  function path(from: GroundPoint, target: GroundPoint, canTraverse = canMove): GroundPoint[] {
    if (!contains(from) || !Number.isFinite(target.x + target.z)) return [];
    const to = projectTarget(target);
    if (!to || componentAt(from) !== componentAt(to)) return [];
    if (canTraverse(from, to)) return [to];
    const endCol = columnAt(to.x);
    const endRow = rowAt(to.z);
    const costs = new Map<number, number>();
    const previous = new Map<number, number>();
    const pending = new CellQueue();
    const enter = (index: number, fromIndex: number, cost: number) => {
      if (cost >= (costs.get(index) ?? Infinity)) return;
      costs.set(index, cost);
      previous.set(index, fromIndex);
      pending.push({ index, score: cost + distance(center(index), to), cost });
    };
    for (const dx of offsets) {
      for (const dz of offsets) {
        const index = indexAt(columnAt(from.x) + dx, rowAt(from.z) + dz);
        if (index >= 0 && canTraverse(from, center(index))) enter(index, -1, distance(from, center(index)));
      }
    }
    while (pending.size) {
      const { index, cost } = pending.pop()!;
      if (cost !== costs.get(index)) continue;
      const here = center(index);
      const col = index % columns;
      const row = Math.floor(index / columns);
      if (Math.abs(endCol - col) <= 1 && Math.abs(endRow - row) <= 1 && canTraverse(here, to)) {
        const route = [to];
        for (let last = index; last >= 0; last = previous.get(last)!) route.push(center(last));
        route.reverse();
        const waypoints: GroundPoint[] = [];
        let last = from;
        for (let i = 0; i < route.length; i++) {
          if (i + 1 < route.length && canTraverse(last, route[i + 1])) continue;
          waypoints.push(route[i]);
          last = route[i];
        }
        return waypoints;
      }
      for (const dx of offsets) {
        for (const dz of offsets) {
          if (!dx && !dz) continue;
          const next = indexAt(col + dx, row + dz);
          if (geology[next] !== Cell.Ground || !canTraverse(here, center(next))) continue;
          enter(next, index, cost + Math.hypot(dx, dz) * step);
        }
      }
    }
    return [];
  }

  return { heightAt: continentHeightAt, contains, componentAt, clear, canMove, projectTarget, path, measure };
}

interface CellCandidate { index: number; score: number; cost: number }

class CellQueue {
  private entries: CellCandidate[] = [];
  get size() { return this.entries.length; }

  push(candidate: CellCandidate) {
    let index = this.entries.push(candidate) - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (this.entries[parent].score <= candidate.score) break;
      this.entries[index] = this.entries[parent];
      index = parent;
    }
    this.entries[index] = candidate;
  }

  pop() {
    const first = this.entries[0];
    const last = this.entries.pop();
    if (!last || !this.size) return first;
    let index = 0;
    while (index * 2 + 1 < this.size) {
      let child = index * 2 + 1;
      if (child + 1 < this.size && this.entries[child + 1].score < this.entries[child].score) child++;
      if (this.entries[child].score >= last.score) break;
      this.entries[index] = this.entries[child];
      index = child;
    }
    this.entries[index] = last;
    return first;
  }
}
