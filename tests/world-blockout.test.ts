import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import layout from '../src/data/world/world-blockout.json';
import { MOVE_SPEED, type GroundPoint } from '../src/scenes/harbor/movement';
import {
  blockoutClickPath, blockoutLength, blockoutStart, closestBlockoutRoad, confineToBlockoutRoad, walkBlockoutStep,
} from '../src/scenes/harbor/world-blockout-navigation';

const landmark = (id: string) => layout.landmarks.find(entry => entry.id === id)!;
const distance = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z);

type RoadSample = GroundPoint & { halfWidth: number; height: number };
type RoadSegment = { from: RoadSample; to: RoadSample };
const roadSample = ([x, z, halfWidth, height]: number[]) => ({ x, z, halfWidth, height });
const vector = (from: GroundPoint, to: GroundPoint) => ({ x: to.x - from.x, z: to.z - from.z });
const cross = (a: GroundPoint, b: GroundPoint) => a.x * b.z - a.z * b.x;

function pointSegmentDistance(point: GroundPoint, { from, to }: RoadSegment) {
  const delta = vector(from, to);
  const offset = vector(from, point);
  const fraction = Math.max(0, Math.min(1, (offset.x * delta.x + offset.z * delta.z) /
    (delta.x ** 2 + delta.z ** 2)));
  return Math.hypot(offset.x - delta.x * fraction, offset.z - delta.z * fraction);
}

function segmentDistance(left: RoadSegment, right: RoadSegment) {
  const a = vector(left.from, left.to);
  const b = vector(right.from, right.to);
  const between = vector(left.from, right.from);
  const determinant = cross(a, b);
  if (determinant !== 0) {
    const first = cross(between, b) / determinant;
    const second = cross(between, a) / determinant;
    if (first >= 0 && first <= 1 && second >= 0 && second <= 1) return 0;
  }
  return Math.min(pointSegmentDistance(left.from, right), pointSegmentDistance(left.to, right),
    pointSegmentDistance(right.from, left), pointSegmentDistance(right.to, left));
}

function measureWalk(points: GroundPoint[]) {
  let length = 0;
  let maxCorrection = 0;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1];
    const b = points[index];
    const segment = distance(a, b);
    length += segment;
    const sampleCount = Math.ceil(segment / 2);
    for (let sample = 1; sample <= sampleCount; sample++) {
      const point = { x: a.x + (b.x - a.x) * sample / sampleCount, z: a.z + (b.z - a.z) * sample / sampleCount };
      maxCorrection = Math.max(maxCorrection, distance(point, confineToBlockoutRoad(point)));
    }
  }
  expect(maxCorrection).toBeLessThan(0.001);
  return length;
}

function takeSteps(from: GroundPoint, path: GroundPoint[], seconds: number) {
  const step = 1 / 120;
  let position = from;
  const noKeys = { x: 0, z: 0 };
  for (let elapsed = 0; path.length && elapsed < seconds; elapsed += step) {
    position = walkBlockoutStep(position, path, noKeys, step);
  }
  expect(path).toHaveLength(0);
  return position;
}

describe('provisional world scale', () => {
  it.each(['dock', 'mine'] as const)('provides a continuous round trip through %s', branch => {
    const waypoints = branch === 'dock' ? [landmark('dock'), landmark('watch')] : [landmark('mine')];
    const summit = landmark('summit');
    const stops = [blockoutStart, ...waypoints, summit];
    const outbound = stops.slice(1).flatMap((stop, index) => blockoutClickPath(stops[index], stop, true));
    const reverse = [...stops].reverse();
    const inbound = reverse.slice(1).flatMap((stop, index) => blockoutClickPath(reverse[index], stop, true));
    expect(distance(outbound.at(-1)!, summit)).toBeLessThan(0.001);
    expect(distance(inbound.at(-1)!, blockoutStart)).toBeLessThan(0.001);
    expect(measureWalk(outbound)).toBeCloseTo(blockoutLength(branch), 5);
    expect(measureWalk(inbound)).toBeCloseTo(blockoutLength(branch), 5);
    const seconds = blockoutLength(branch) / MOVE_SPEED;
    expect(seconds).toBeGreaterThan(600);
    const reachedSummit = takeSteps(blockoutStart, outbound, seconds + 1);
    expect(distance(reachedSummit, summit)).toBeLessThan(0.01);
    expect(distance(takeSteps(reachedSummit, inbound, seconds + 1), blockoutStart)).toBeLessThan(0.01);
  });

  it('places all survey anchors inside their illustrated biomes and joins the mountain and mine to the southern sanctuary', () => {
    const regions = Object.fromEntries(layout.regions.map(region => [region.id, landmark(region.anchor)]));
    expect(layout.regions.map(region => region.level)).toEqual(['安全區', '1–5', '5–10', '9–14', '16–20', '15–20']);
    expect(regions.harbor.z).toBeLessThan(regions.grassland.z);
    expect(regions.grassland.z).toBeLessThan(regions.forest.z);
    expect(regions.forest.x).toBeLessThan(regions.harbor.x);
    expect(regions.mine.x).toBeGreaterThan(regions.harbor.x);
    expect(regions.mountain.z).toBeGreaterThan(regions.forest.z);
    expect(regions.sanctuary.z).toBeLessThan(regions.mine.z);
    expect(regions.sanctuary.x).toBeGreaterThan(regions.harbor.x);
    for (const { anchor, polygon } of layout.regions) {
      const { x, z } = landmark(anchor);
      const crossings = polygon.filter(([a, b], index) => {
        const [c, d] = polygon[(index + 1) % polygon.length];
        return (b > z) !== (d > z) && x < a + (c - a) * (z - b) / (d - b);
      });
      expect(crossings.length % 2, anchor).toBe(1);
      expect(closestBlockoutRoad({ x, z }).gap).toBe(0);
    }
  });

  it('leaves a gap between unconnected road corridors and joins connected segments at equal heights', () => {
    const edges = Object.entries(layout.sections).flatMap(([name, points]) =>
      points.slice(1).map((p, index) => ({
        name: name + '[' + index + ']', from: roadSample(points[index]), to: roadSample(p),
      })));
    for (const [index, left] of edges.entries()) {
      for (const right of edges.slice(index + 1)) {
        const pair = left.name + ' and ' + right.name;
        const joints = [left.from, left.to].flatMap(a =>
          [right.from, right.to].filter(b => distance(a, b) === 0).map(b => a.height - b.height));
        if (joints.length) {
          expect(joints, pair).toEqual([0]);
          continue;
        }
        // Max endpoint widths bound each tapered corridor, including its rounded ends.
        const walkingRadii = Math.max(left.from.halfWidth, left.to.halfWidth) +
          Math.max(right.from.halfWidth, right.to.halfWidth) - 2 * layout.playerRadiusM;
        expect(segmentDistance(left, right) - walkingRadii, pair).toBeGreaterThan(0);
      }
    }
  });

  it('keeps the departure from the shared mountain town level until the routes separate', () => {
    const [town, startOfAscent] = layout.sections.ridge.map(roadSample);
    expect(startOfAscent.height).toBe(town.height);
    expect(distance(town, startOfAscent)).toBeGreaterThan(50);
  });

  it('keeps the shared opening route aligned and outside clicks neutral', () => {
    expect(layout.sections.harbor.map(point => point.slice(0, 2))).toEqual([
      [0, 4], [0, 6], [0, 9], [0, 18], [0, 24], [12, 38], [12, 68],
    ]);
    expect(blockoutClickPath(blockoutStart, { x: 650, z: 40 }, true)).toEqual([]);
    expect(closestBlockoutRoad(landmark('gate')).height).toBe(0);
    expect(closestBlockoutRoad(landmark('summit')).height).toBe(139);
  });

  it('ships the editable Blender master and terrain, roads and landmarks in the exported GLB', () => {
    expect(readFileSync(layout.source.blend).length).toBeGreaterThan(1024);
    const bytes = readFileSync('public' + layout.source.glb);
    expect(bytes.toString('ascii', 0, 4)).toBe('glTF');
    const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
    const nodes = new Set(gltf.nodes.map((node: { name?: string }) => node.name));
    for (const section of Object.keys(layout.sections)) expect(nodes.has('Road_' + section)).toBe(true);
    for (const { id } of layout.landmarks) expect(nodes.has('Landmark_' + id)).toBe(true);
    for (const name of ['Study_Terrain', 'Study_Water', 'Study_Walker_Marker']) expect(nodes.has(name)).toBe(true);
    for (const name of ['Ferry mast', 'Sunlit grassland foliage', 'Mossed watch ruin', 'Cyan echo quartz',
      'Broken snow ridge', 'Violet roof pinnacle']) {
      expect(nodes.has(name) || gltf.materials.some((material: { name: string }) => material.name === name))
        .toBe(true);
    }
    const roads = gltf.materials.filter((material: { name: string }) => material.name.startsWith('Clay and gravel'));
    const palette = new Set(roads.map((material: { pbrMetallicRoughness: { baseColorFactor: number[] } }) =>
      JSON.stringify(material.pbrMetallicRoughness.baseColorFactor)));
    expect(palette.size).toBe(Object.keys(layout.sections).length);
  });
});
