import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/loaders/glTF';
import { expect, it } from 'vitest';
import layout from '../src/data/world/world-blockout.json';
import { dressContinentHilltown } from '../src/scenes/harbor/continent-hilltown';
import { createContinentNavigation } from '../src/scenes/harbor/continent-navigation';
import { continentFootprints, continentSolids } from '../src/scenes/harbor/continent-obstacles';
import { continentHeightAt, createContinentSurface } from '../src/scenes/harbor/continent-surface';

it('supports both stone houses and guard towers below grade and preserves the cliff road', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const { meshes } = await ImportMeshAsync(readFileSync('public' + layout.source.glb), scene, { pluginExtension: '.glb' });
    const world = new TransformNode('Blockout world', scene);
    world.rotation.y = Math.PI;
    for (const mesh of meshes) if (!mesh.parent) mesh.parent = world;
    const solids = continentSolids(meshes);
    const { meshes: added, replaced } = dressContinentHilltown(scene, meshes, continentHeightAt);
    const stems = added.filter(mesh => mesh.name.startsWith('Hilltown foundation') && !mesh.name.endsWith('cap'));
    const steps = added.filter(mesh => mesh.name.startsWith('Hilltown door steps'));
    expect(stems).toHaveLength(5);
    expect(stems.filter(mesh => mesh.name.includes('Upper enclosure')).map(mesh => mesh.name))
      .toEqual(['Hilltown foundation Upper enclosure.001']);
    expect(steps).toHaveLength(2);
    expect(added.filter(mesh => mesh.name.startsWith('Sanctuary foundation') && !mesh.name.endsWith('cap'))).toHaveLength(2);
    expect(added.filter(mesh => mesh.name.startsWith('Sanctuary terraced wall'))).toHaveLength(12);
    expect(replaced.map(mesh => mesh.name)).toEqual(['Upper enclosure.002', 'Upper enclosure.003']);
    expect(replaced.every(mesh => !mesh.isVisible && mesh.isEnabled())).toBe(true);
    expect(added.every(mesh => !mesh.isPickable)).toBe(true);
    for (const stem of stems) {
      const name = stem.name.slice('Hilltown foundation '.length);
      const existing = scene.getMeshByName(name)!;
      const cap = scene.getMeshByName(stem.name + ' cap')!;
      for (const mesh of [stem, cap, existing]) mesh.computeWorldMatrix(true);
      const foundation = stem.getBoundingInfo().boundingBox;
      const original = existing.getBoundingInfo().boundingBox;
      const { minimumWorld: min, maximumWorld: max } = original;
      const dryCorners = [min.x, max.x].flatMap(x => [min.z, max.z].map(z => continentHeightAt({ x, z })!));
      expect(foundation.minimumWorld.y).toBeLessThan(Math.min(...dryCorners));
      expect(cap.getBoundingInfo().boundingBox.maximumWorld.y).toBeGreaterThan(min.y);
      expect(foundation.minimumWorld.x).toBeCloseTo(min.x);
      expect(foundation.maximumWorld.z).toBeCloseTo(max.z);
    }
    expect(continentSolids([...meshes, ...added])).toEqual(solids);
    const navigation = createContinentNavigation(createContinentSurface(continentFootprints(solids, [])));
    const town = { x: 445, z: 385 };
    expect(navigation.canTraverse({ x: 462, z: 390 }, town)).toBe(true);
    expect(navigation.canTraverse(town, { x: 480, z: 374 })).toBe(true);
    expect(navigation.canTraverse({ x: 499, z: 418 }, town)).toBe(true);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
