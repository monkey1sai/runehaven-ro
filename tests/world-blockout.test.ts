import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import layout from '../src/data/world/world-blockout.json';
import { MOVE_SPEED, type GroundPoint } from '../src/scenes/harbor/movement';
import {
  blockoutClickPath, blockoutLength, blockoutStart, closestBlockoutRoad, confineToBlockoutRoad, walkBlockoutStep,
} from '../src/scenes/harbor/world-blockout-navigation';

const landmark = (id: string) => layout.landmarks.find(entry => entry.id === id)!;
const distance = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z);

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
    const via = landmark(branch);
    const summit = landmark('summit');
    const outbound = [...blockoutClickPath(blockoutStart, via, true), ...blockoutClickPath(via, summit, true)];
    const inbound = [...blockoutClickPath(summit, via, true), ...blockoutClickPath(via, blockoutStart, true)];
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
    const roads = gltf.materials.filter((material: { name: string }) => material.name.startsWith('Clay and gravel'));
    const palette = new Set(roads.map((material: { pbrMetallicRoughness: { baseColorFactor: number[] } }) =>
      JSON.stringify(material.pbrMetallicRoughness.baseColorFactor)));
    expect(palette.size).toBe(Object.keys(layout.sections).length);
  });
});
