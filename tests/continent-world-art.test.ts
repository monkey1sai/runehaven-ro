import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import discoveries from '../src/data/world/continent-discoveries.json';
import footprints from '../src/data/world/continent-decor-obstacles.json';
import surface from '../src/data/world/continent-surface.json';
import layout from '../src/data/world/world-blockout.json';

type Primitive = { attributes: { POSITION: number; COLOR_0?: number; TEXCOORD_0?: number }; indices: number };
type Glb = {
  meshes: { name: string; primitives: Primitive[] }[];
  nodes: { name: string; children?: number[] }[];
  accessors: { bufferView: number; byteOffset?: number; count: number; componentType: number }[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
};

function openWorld() {
  const bytes = readFileSync('public' + layout.source.glb);
  const jsonEnd = 20 + bytes.readUInt32LE(12);
  const model = JSON.parse(bytes.toString('utf8', 20, jsonEnd)) as Glb;
  const binary = jsonEnd + 8;
  const accessor = (index: number, itemBytes: number) => {
    const item = model.accessors[index];
    const view = model.bufferViews[item.bufferView];
    const start = binary + (view.byteOffset ?? 0) + (item.byteOffset ?? 0);
    return { ...item, start, stride: view.byteStride ?? itemBytes };
  };
  const positions = (primitive: Primitive) => {
    const { start, stride, count } = accessor(primitive.attributes.POSITION, 12);
    return Array.from({ length: count }, (_, index) => {
      const byte = start + stride * index;
      return [bytes.readFloatLE(byte), bytes.readFloatLE(byte + 4), -bytes.readFloatLE(byte + 8)];
    });
  };
  const indices = (primitive: Primitive) => {
    const useShort = model.accessors[primitive.indices].componentType === 5123;
    const { start, stride, count } = accessor(primitive.indices, useShort ? 2 : 4);
    return Array.from({ length: count }, (_, index) => {
      const byte = start + stride * index;
      return useShort ? bytes.readUInt16LE(byte) : bytes.readUInt32LE(byte);
    });
  };
  return { model, positions, indices };
}

it('exports both navigation triangles for every painted continent cell and builds every discovery', () => {
  const { model, positions, indices } = openWorld();
  const terrain = model.meshes.filter(mesh => mesh.name.startsWith('Study_Terrain_'));
  const visited = Array.from({ length: surface.rows }, () => new Uint8Array(surface.columns));
  expect(terrain.length).toBeGreaterThan(6);
  for (const mesh of terrain) {
    for (const primitive of mesh.primitives) {
      expect(primitive.attributes.COLOR_0).toBeDefined();
      expect(primitive.attributes.TEXCOORD_0).toBeDefined();
      const vertices = positions(primitive).map(([x, y, z]) => {
        const col = (x - surface.origin[0]) / surface.step;
        const row = (z - surface.origin[1]) / surface.step;
        const expected = surface.heights[row * (surface.columns + 1) + col];
        if (!Number.isInteger(row) || !Number.isInteger(col) || Math.abs(y - expected) > 0.0002) {
          throw new Error(`Terrain geometry and height grid disagree at ${x}, ${z}`);
        }
        return [col, row];
      });
      const corners = indices(primitive);
      for (let i = 0; i < corners.length; i += 3) {
        const triangle = corners.slice(i, i + 3).map(index => vertices[index]);
        const col = Math.min(...triangle.map(point => point[0]));
        const row = Math.min(...triangle.map(point => point[1]));
        const signature = triangle.map(([c, r]) => c - col + 2 * (r - row)).sort().join('');
        const bit = signature === '013' ? 1 : signature === '023' ? 2 : 0;
        if (!bit || visited[row][col] & bit) throw new Error(`Invalid terrain diagonal at cell ${col}, ${row}`);
        visited[row][col] |= bit;
      }
    }
  }
  expect(visited.map(row => Array.from(row).join(''))).toEqual(surface.cells.map(row => row.replace(/[1-6]/g, '3')));
  for (const site of discoveries) {
    const node = model.nodes.find(node => node.name === `WorldSite_${site.id}`);
    expect(node?.children?.some(index => model.nodes[index].name.startsWith('SolidWorld_')), site.id).toBe(true);
  }
});

it('preserves one collision rectangle per connected tree trunk or rock in the batched scenery', () => {
  const { model, positions, indices } = openWorld();
  const perCell = new Map<string, number[][]>();
  const key = (box: number[]) => `${Math.round((box[0] + box[2]) / 2)},${Math.round((box[1] + box[3]) / 2)}`;
  for (const box of footprints) perCell.set(key(box), [...(perCell.get(key(box)) ?? []), box]);
  let validated = 0;
  for (const mesh of model.meshes.filter(mesh => mesh.name.startsWith('DecorationWorld_'))) {
    for (const primitive of mesh.primitives) {
      const vertices = positions(primitive);
      const byPosition = new Map<string, number>();
      const parent = vertices.map((vertex, index) => {
        const position = vertex.join(',');
        if (!byPosition.has(position)) byPosition.set(position, index);
        return byPosition.get(position)!;
      });
      function root(index: number): number {
        while (parent[index] !== index) index = parent[index];
        return index;
      }
      const corners = indices(primitive);
      for (let i = 0; i < corners.length; i += 3) {
        parent[root(corners[i + 1])] = root(corners[i]);
        parent[root(corners[i + 2])] = root(corners[i]);
      }
      const boxes = new Map<number, number[]>();
      for (const [index, [x, , z]] of vertices.entries()) {
        const component = root(index);
        const box = boxes.get(component) ?? [x, z, x, z];
        boxes.set(component, [Math.min(x, box[0]), Math.min(z, box[1]), Math.max(x, box[2]), Math.max(z, box[3])]);
      }
      for (const box of boxes.values()) {
        const cell = perCell.get(key(box)) ?? [];
        expect(cell.some(footprint => footprint.every((value, index) => Math.abs(value - box[index]) < 0.0002)),
          `${mesh.name} at ${box.join(', ')}`).toBe(true);
        validated++;
      }
    }
  }
  expect(validated).toBe(footprints.length);
});

it('keeps the six exploration approaches open between their scenery', () => {
  const radius = layout.playerRadiusM;
  for (const site of discoveries) {
    const trail = site.trail ?? [];
    for (let segment = 1; segment < trail.length; segment++) {
      const [ax, az] = trail[segment - 1];
      const [bx, bz] = trail[segment];
      const steps = Math.ceil(Math.hypot(bx - ax, bz - az) * 2);
      for (let step = 0; step <= steps; step++) {
        const x = ax + (bx - ax) * step / steps;
        const z = az + (bz - az) * step / steps;
        const blocked = footprints.some(([left, near, right, far]) =>
          x >= left - radius && x <= right + radius && z >= near - radius && z <= far + radius);
        if (blocked) throw new Error(`${site.id} blocked at (${x}, ${z})`);
      }
    }
  }
});
