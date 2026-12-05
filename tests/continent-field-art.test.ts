import { readFileSync } from 'node:fs';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { Scene as BabylonScene } from '@babylonjs/core/scene';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { expect, it, vi } from 'vitest';
import { loadContinentFieldArt } from '../src/scenes/harbor/continent-field-art';
import { clearRoadOverburden } from '../src/scenes/harbor/continent-road-cut';

vi.mock('@babylonjs/core/Loading/sceneLoader', () => ({ ImportMeshAsync: vi.fn() }));

const base = 'assets_raw/world/harbor/field-art/continent-field-art';

it('packages working road-edge alpha and recolored ridges from the Blender master', () => {
  const bytes = readFileSync(base + '.glb');
  expect(bytes.toString('ascii', 0, 4)).toBe('glTF');
  expect(bytes.length).toBeLessThan(5_000_000);
  expect(readFileSync(base + '.blend').length).toBeGreaterThan(1024);
  const binary = 20 + bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.toString('utf8', 20, binary));
  const verge = gltf.meshes.filter((mesh: { name: string }) => mesh.name.startsWith('FieldArt_Road_graded'));
  expect(verge.map((mesh: { name: string }) => mesh.name).sort()).toEqual(
    Array.from({ length: 11 }, (_, i) => `FieldArt_Road_graded_verge_${i + 1}`).sort(),
  );
  for (const mesh of verge) {
    const primitive = mesh.primitives[0];
    const material = gltf.materials[primitive.material];
    expect(material.alphaMode).toBe('BLEND');
    const texture = gltf.textures[material.pbrMetallicRoughness.baseColorTexture.index];
    expect(gltf.images[texture.source].bufferView).toBeDefined();
    expect(primitive.attributes.COLOR_1).toBeUndefined();
    const colors = gltf.accessors[primitive.attributes.COLOR_0];
    expect(colors).toMatchObject({ type: 'VEC4', normalized: true });
    expect([5121, 5123]).toContain(colors.componentType);
    const view = gltf.bufferViews[colors.bufferView];
    const start = binary + 8 + (view.byteOffset ?? 0) + (colors.byteOffset ?? 0);
    const componentBytes = colors.componentType === 5121 ? 1 : 2;
    const fades = new Set<number>();
    for (let i = 0; i < colors.count; i++) {
      const byte = start + i * (view.byteStride ?? 4 * componentBytes) + 3 * componentBytes;
      fades.add(bytes.readUIntLE(byte, componentBytes));
    }
    expect(fades.has(0) && fades.has(256 ** componentBytes - 1) && fades.size > 10).toBe(true);
  }
  const ridges = gltf.meshes.filter((mesh: { name: string }) => mesh.name.startsWith('FieldArt_Plowed_earth'));
  expect(ridges).toHaveLength(5);
  const fork = gltf.nodes.filter((node: { name: string }) => node.name.startsWith('FieldArt_Fork_'));
  expect(fork.map((node: { name: string }) => node.name).sort()).toEqual([
    'FieldArt_Fork_Apron', 'FieldArt_Fork_MineAndSnowPictograms', 'FieldArt_Fork_MineLettering',
    'FieldArt_Fork_SnowLettering', 'FieldArt_Fork_TimberAndStone',
  ]);
  const apron = gltf.meshes[fork.find((node: { name: string }) => node.name === 'FieldArt_Fork_Apron').mesh];
  expect(gltf.materials[apron.primitives[0].material].alphaMode).toBe('BLEND');
  for (const name of ['mine', 'dock', 'ridge']) {
    const swatch = gltf.meshes.find((mesh: { name: string }) => mesh.name === `FieldArt_Surface_${name}`);
    const surface = gltf.materials[swatch.primitives[0].material];
    const textureIds = [surface.pbrMetallicRoughness.baseColorTexture.index, surface.normalTexture.index];
    for (const index of textureIds) expect(gltf.images[gltf.textures[index].source].bufferView).toBeDefined();
  }
});

it('gives the actual mine road and adjoining surface continuous UVs without changing their footprint', async () => {
  const engine = new NullEngine();
  const scene = new BabylonScene(engine);
  const model = readFileSync('public/assets/world/harbor/world-blockout.glb');
  const binary = 20 + model.readUInt32LE(12);
  const gltf = JSON.parse(model.toString('utf8', 20, binary));
  function surface(name: string) {
    const primitive = gltf.meshes.find((item: { name: string }) => item.name === name).primitives[0];
    const accessor = gltf.accessors[primitive.attributes.POSITION];
    const view = gltf.bufferViews[accessor.bufferView];
    const start = binary + 8 + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const points = [];
    for (let i = 0; i < accessor.count; i++) {
      const vertex = start + i * (view.byteStride ?? 12);
      points.push(model.readFloatLE(vertex), model.readFloatLE(vertex + 4), model.readFloatLE(vertex + 8));
    }
    const mesh = new Mesh(name, scene);
    mesh.setVerticesData(VertexBuffer.PositionKind, points);
    return { mesh, points };
  }
  try {
    const swatch = new Mesh('FieldArt_Surface_mine', scene);
    swatch.material = new PBRMaterial('mine swatch', scene);
    const road = surface('Road_mine');
    const join = surface('Road_Junction_2');
    vi.mocked(ImportMeshAsync).mockResolvedValueOnce({
      meshes: [swatch], particleSystems: [], skeletons: [], animationGroups: [],
      transformNodes: [], geometries: [], lights: [], spriteManagers: [],
    });
    await loadContinentFieldArt(scene, new TransformNode('world', scene), [road.mesh, join.mesh]);
    expect(swatch.isEnabled()).toBe(false);
    for (const { mesh, points } of [road, join]) {
      expect(mesh.material).toBe(swatch.material);
      expect(Array.from(mesh.getVerticesData(VertexBuffer.PositionKind)!)).toEqual(points);
      const uvs = Array.from(mesh.getVerticesData(VertexBuffer.UVKind)!);
      expect(uvs.every(Number.isFinite)).toBe(true);
      expect(new Set(uvs.filter((_, i) => i % 2 === 0)).size).toBeGreaterThan(3);
    }
    const mineUv = Array.from(road.mesh.getVerticesData(VertexBuffer.UVKind)!);
    expect(Math.max(...mineUv.filter((_, i) => i % 2 !== 0))).toBeGreaterThan(170);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

it('replaces only the meadow crop batches and leaves the new scenery out of the ground picker', async () => {
  const art = { parent: null, isPickable: true, receiveShadows: false } as unknown as AbstractMesh;
  const world = {} as TransformNode;
  const seed = (name: string) => ({ name, setEnabled: vi.fn() });
  const oldTerrace = seed('DetailWorld_Cultivated terraces_-2_1');
  const oldHarborCrop = seed('DetailWorld_Cultivated terraces_0_0');
  const walkable = seed('Road_valley');
  const base = [oldTerrace, oldHarborCrop, walkable] as unknown as AbstractMesh[];
  const scene = {} as Scene;
  vi.mocked(ImportMeshAsync).mockResolvedValueOnce({ meshes: [art] } as Awaited<ReturnType<typeof ImportMeshAsync>>);
  expect(await loadContinentFieldArt(scene, world, base)).toEqual([art]);
  expect(art).toMatchObject({ parent: world, isPickable: false, receiveShadows: true });
  expect(oldTerrace.setEnabled).toHaveBeenCalledWith(false);
  expect(oldHarborCrop.setEnabled).not.toHaveBeenCalled();
  expect(walkable.setEnabled).not.toHaveBeenCalled();
});

it('keeps the old crop geometry enabled when Blender asset loading fails', async () => {
  const hideOld = vi.fn();
  const old = { name: 'DetailWorld_Cultivated terraces_-2_1', setEnabled: hideOld } as unknown as AbstractMesh;
  vi.mocked(ImportMeshAsync).mockRejectedValueOnce(new Error('missing model'));
  await expect(loadContinentFieldArt({} as Scene, {} as TransformNode, [old])).rejects.toThrow('missing model');
  expect(hideOld).not.toHaveBeenCalled();
});

it('replaces the fork marker only while keeping all three navigation meshes enabled', async () => {
  const meshes = [{ name: 'FieldArt_Fork_TimberAndStone' }] as unknown as AbstractMesh[];
  const seed = (name: string, parent: string) => ({ name, parent: { name: parent }, setEnabled: vi.fn() });
  const old = [seed('Signpost', 'Landmark_fork'), seed('Waymark board', 'Landmark_fork')];
  const keep = [seed('Signpost', 'Other landmark'), ...['valley', 'mine', 'dock'].map(road => seed('Road_' + road, 'world'))];
  vi.mocked(ImportMeshAsync).mockResolvedValueOnce({ meshes } as Awaited<ReturnType<typeof ImportMeshAsync>>);
  await loadContinentFieldArt({} as Scene, {} as TransformNode, [...old, ...keep] as unknown as AbstractMesh[]);
  for (const mesh of old) expect(mesh.setEnabled).toHaveBeenCalledWith(false);
  for (const mesh of keep) expect(mesh.setEnabled).not.toHaveBeenCalled();
});

it('cuts exposed ground inside the paving footprint without editing either mesh geometry', () => {
  const engine = new NullEngine();
  const scene = new BabylonScene(engine);
  const soil = new PBRMaterial('soil', scene);
  const ridge = new Mesh('Road_ridge', scene);
  const near = new Mesh('Study_Terrain_near', scene);
  const bend = new Mesh('Study_Terrain_bend', scene);
  const far = new Mesh('Study_Terrain_far', scene);
  const paving = [0, 4, 0, 10, 3, 0, 10, 5, 10];
  const ground = [0, 4.2, 0, 10, 4, 0, 10, 5.1, 10];
  ridge.setVerticesData(VertexBuffer.PositionKind, paving);
  ridge.setIndices([0, 1, 2]);
  near.setVerticesData(VertexBuffer.PositionKind, ground);
  bend.setVerticesData(VertexBuffer.PositionKind, ground);
  far.setVerticesData(VertexBuffer.PositionKind, ground);
  bend.position.x = 5;
  far.position.x = 200;
  near.material = bend.material = far.material = soil;
  try {
    clearRoadOverburden(ridge, [near, bend, far]);
    const plugin = near.material?.pluginManager?.getPlugin('ContinentRoadCut');
    expect(plugin?.getCustomCode('fragment')?.CUSTOM_FRAGMENT_MAIN_BEGIN).toContain('if (roadCutAbove');
    expect(bend.material).toBe(near.material);
    expect(far.material).toBe(soil);
    expect(Array.from(near.getVerticesData(VertexBuffer.PositionKind)!)).toEqual(ground);
    expect(Array.from(ridge.getVerticesData(VertexBuffer.PositionKind)!)).toEqual(paving);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
