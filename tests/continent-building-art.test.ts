import { readFileSync, readdirSync } from 'node:fs';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Ray } from '@babylonjs/core/Culling/ray';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import '@babylonjs/loaders/glTF';
import { expect, it } from 'vitest';
import layout from '../src/data/world/world-blockout.json';
import { installContinentBuildingArt } from '../src/scenes/harbor/continent-building-art';
import { loadContinentPort } from '../src/scenes/harbor/continent-port';
import { continentHeightAt } from '../src/scenes/harbor/continent-surface';
import { continentSolids, horizontalFootprint } from '../src/scenes/harbor/continent-obstacles';

it('maps the actual mill frames, limewash and village roofs without redesigning their colliders', async () => {
  const engine = new NullEngine({ renderWidth: 800, renderHeight: 600, textureSize: 512,
    deterministicLockstep: false, lockstepMaxSteps: 4 });
  const scene = new Scene(engine);
  const load = (url: string, parent: Scene) =>
    ImportMeshAsync(readFileSync(url.startsWith('/assets_raw/') ? url.slice(1) : 'public' + url), parent, { pluginExtension: '.glb' });
  try {
    const world = await load(layout.source.glb, scene);
    const holder = new TransformNode('Game world facing', scene);
    holder.rotation.y = Math.PI;
    for (const mesh of world.meshes) if (!mesh.parent) mesh.parent = holder;
    const port = await loadContinentPort(scene, world.meshes, () => 0.7, load);
    const limewash = scene.meshes.filter(mesh => mesh.material?.name === 'Warm white limewash');
    expect(limewash.length).toBeGreaterThan(1);
    const worldRoof = world.meshes.find(mesh => mesh.isEnabled()
      && mesh.name.startsWith('Gabled roof') && mesh.material?.name === 'Burnt clay roof')!;
    const worldHouse = world.meshes.find(mesh => mesh.name.startsWith('Stone house') && mesh.isEnabled())!;
    const road = world.meshes.find(mesh => mesh.name === 'Road_valley')!;
    const originalRoad = road.material;
    const beforePositions = worldRoof.getVerticesData(VertexBuffer.PositionKind);
    const colliderCount = port.footprints.length;
    const water = scene.getMeshByName('Harbor_Water')!;
    const nativeWaterColors = water.getVerticesData(VertexBuffer.ColorKind)!;
    const waterColorChannels = water.getVertexBuffer(VertexBuffer.ColorKind)!.getSize();
    const waterAt = (x: number, z: number) =>
      new Ray(new Vector3(x, 4, z), Vector3.Down()).intersectsMesh(water).pickedPoint!.y;
    const seam = { x: -4, z: 30 };
    const seamHeight = continentHeightAt(seam)!;
    const seawardHeight = waterAt(-4, 10);
    const bridge = port.ground.find(mesh => mesh.name.startsWith('Road_CedarDeck'))!;
    const nativeBridge = bridge.getVerticesData(VertexBuffer.PositionKind);
    const obstacles = continentSolids(world.meshes).map(horizontalFootprint);
    const cliffs = world.meshes.filter(mesh => /^(Basalt peak foot|Broken snow ridge|Mine fault wall)/.test(mesh.name));
    const cliffPositions = cliffs.map(mesh => mesh.getVerticesData(VertexBuffer.PositionKind));
    const snowTrails = world.meshes.filter(mesh => /^DetailWorld_(ridge-beacon|wind-shelter) approach path/.test(mesh.name));
    const snowTrailPositions = snowTrails.map(mesh => mesh.getVerticesData(VertexBuffer.PositionKind));
    expect(snowTrails.length).toBeGreaterThanOrEqual(2);
    expect(cliffs).toHaveLength(12);
    expect(cliffs.every(mesh => !mesh.isVerticesDataPresent(VertexBuffer.UVKind))).toBe(true);
    expect(waterAt(seam.x, seam.z)).toBeLessThan(seamHeight);
    expect(worldRoof.isVerticesDataPresent(VertexBuffer.UVKind)).toBe(false);
    await installContinentBuildingArt(scene, (source, parent, options) =>
      typeof source === 'string' && source.startsWith('/assets_raw/world/harbor/pilot/')
        ? load(source, parent!) : ImportMeshAsync(source, parent, options));
    const plaster = limewash[0].material as PBRMaterial;
    expect(plaster.name).toBe('Architecture / limewash');
    expect(plaster.albedoTexture?.gammaSpace).toBe(true);
    expect(plaster.bumpTexture?.gammaSpace).toBe(false);
    expect(limewash.every(mesh => mesh.material === plaster)).toBe(true);
    expect(scene.materials.some(material => material.name === 'Architecture / darkBeam')).toBe(true);
    expect(worldRoof.material?.name).toBe('Architecture / slate');
    expect(scene.materials.some(material => material.name === 'Architecture / terracotta')).toBe(true);
    expect(worldRoof.isVerticesDataPresent(VertexBuffer.UVKind)).toBe(true);
    expect(worldHouse.material?.name).toBe('Architecture / coastalWall');
    expect(worldRoof.getVerticesData(VertexBuffer.PositionKind)).toEqual(beforePositions);
    expect(port.footprints).toHaveLength(colliderCount);
    expect(road.material).toBe(originalRoad);
    expect(waterAt(seam.x, seam.z)).toBeGreaterThan(seamHeight);
    const waterColors = water.getVerticesData(VertexBuffer.ColorKind)!;
    expect(water.getVertexBuffer(VertexBuffer.ColorKind)!.getSize()).toBe(waterColorChannels);
    expect(waterColors).toHaveLength(water.getTotalVertices() * waterColorChannels);
    expect(waterColors.every(color => Number.isFinite(color) && color > 0)).toBe(true);
    expect(Array.from(waterColors.slice(-30))).toEqual(Array.from(nativeWaterColors.slice(-30)));
    expect(waterAt(-4, 10)).toBeCloseTo(seawardHeight, 6);
    expect(waterAt(0, 14)).toBeLessThan(0);
    expect(bridge.getVerticesData(VertexBuffer.PositionKind)).toEqual(nativeBridge);
    expect(continentHeightAt(seam)).toBe(seamHeight);
    expect(continentSolids(world.meshes).map(horizontalFootprint)).toEqual(obstacles);
    expect(cliffs.map(mesh => mesh.getVerticesData(VertexBuffer.PositionKind))).toEqual(cliffPositions);
    expect(cliffs.every(mesh => mesh.isVerticesDataPresent(VertexBuffer.UVKind))).toBe(true);
    expect(world.meshes.find(mesh => mesh.name === 'Basalt peak foot.001')?.material?.name).toBe('Architecture / frostBasalt');
    expect(world.meshes.find(mesh => mesh.name === 'Broken snow ridge.002')?.material?.name).toBe('Architecture / snowRidge');
    expect(world.meshes.find(mesh => mesh.name === 'Mine fault wall')?.material?.name).toBe('Architecture / mineStrata');
    const relief = scene.meshes.filter(mesh => mesh.name.startsWith('Cliff relief / '));
    expect(relief.map(mesh => mesh.name.slice('Cliff relief / '.length)).sort()).toEqual(cliffs.map(mesh => mesh.name).sort());
    expect(relief.every(mesh => !mesh.isPickable && mesh.isVerticesDataPresent(VertexBuffer.UVKind))).toBe(true);
    expect(relief.reduce((total, mesh) => total + mesh.getTotalIndices() / 3, 0)).toBeLessThan(18_000);
    expect(snowTrails.every(mesh => mesh.material?.name === 'Architecture / snowTrail')).toBe(true);
    expect(snowTrails.map(mesh => mesh.getVerticesData(VertexBuffer.PositionKind))).toEqual(snowTrailPositions);
    const beaconProps = scene.meshes.filter(mesh => mesh.name.startsWith('Windgap '));
    expect(beaconProps).toHaveLength(6);
    expect(beaconProps.every(mesh => !mesh.isPickable)).toBe(true);
    expect(scene.getMeshByName('Windgap stacked wall')?.material?.name).toBe('Architecture / windbreak');
    const facades = scene.meshes.filter(mesh => mesh.name.startsWith('Meadow facade'));
    expect(facades.length).toBeLessThan(30);
    for (const name of ['farmhouse', 'weaver', 'granary', 'carpenter']) {
      expect(facades.some(mesh => mesh.name.startsWith(`Meadow facade ${name}`))).toBe(true);
    }
    expect(facades.every(mesh => !mesh.isPickable && mesh.isVerticesDataPresent(VertexBuffer.UVKind))).toBe(true);
    for (const mesh of facades) {
      mesh.computeWorldMatrix(true);
      expect(mesh.getBoundingInfo().boundingBox.centerWorld.x).toBeLessThan(-175);
    }
    expect(scene.materials.some(material => material.name === 'Architecture / bluePaint')).toBe(true);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

it('ships five pairs of tiled color and relief maps within the web budget', () => {
  const folder = 'src/data/world/building-materials/';
  const names = readdirSync(folder).filter(name => name.endsWith('.png'));
  const bytes = names.map(name => {
    const png = readFileSync(folder + name);
    const side = name.endsWith('-normal.png') ? 256 : 512;
    expect(png.toString('ascii', 12, 16)).toBe('IHDR');
    expect(png.readUInt32BE(16)).toBe(side);
    expect(png.readUInt32BE(20)).toBe(side);
    return png.length;
  });
  expect(names).toHaveLength(10);
  expect(bytes.reduce((total, length) => total + length)).toBeLessThan(2.5 * 1024 * 1024);
  expect(readFileSync('assets_raw/world/harbor/pilot/meadow-facades.glb').length).toBeLessThan(600_000);
  expect(readFileSync('assets_raw/world/harbor/pilot/continent-cliff-relief.glb').length).toBeLessThan(900_000);
  expect(readFileSync('assets_raw/world/harbor/pilot/frostspine-beacon-props.glb').length).toBeLessThan(250_000);
  const cliffFolder = 'src/data/world/cliff-materials/';
  const cliffMaps = readdirSync(cliffFolder).filter(name => name.endsWith('.png'));
  expect(cliffMaps).toHaveLength(4);
  expect(cliffMaps.reduce((total, name) => total + readFileSync(cliffFolder + name).length, 0)).toBeLessThan(850_000);
});
