import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/loaders/glTF';
import { expect, it } from 'vitest';
import layout from '../src/data/world/world-blockout.json';
import discoveries from '../src/data/world/continent-discoveries.json';
import { createContinentNavigation } from '../src/scenes/harbor/continent-navigation';
import { continentFootprints, continentSolids } from '../src/scenes/harbor/continent-obstacles';
import { loadContinentPort } from '../src/scenes/harbor/continent-port';
import { loadContinentShipyard } from '../src/scenes/harbor/continent-shipyard';
import { continentHeightAt, createContinentSurface } from '../src/scenes/harbor/continent-surface';

it('replaces the dry boat frame with a haulway entering the sea while preserving the discovery approach', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const load = (url: string, target: Scene) => ImportMeshAsync(
    readFileSync(url.startsWith('/assets_raw/') ? url.slice(1) : 'public' + url),
    target, { pluginExtension: '.glb' },
  );
  try {
    const world = await load(layout.source.glb, scene);
    const root = new TransformNode('Blockout world', scene);
    root.rotation.y = Math.PI;
    for (const mesh of world.meshes) if (!mesh.parent) mesh.parent = root;
    const port = await loadContinentPort(scene, world.meshes, continentHeightAt, load);
    const before = continentSolids(world.meshes).filter(mesh => mesh.name.startsWith('SolidWorld_Shipwright'));
    expect(before.length).toBeGreaterThan(0);
    const shipyard = await loadContinentShipyard(scene, world.meshes, load);
    expect(before.every(mesh => !mesh.isEnabled())).toBe(true);
    expect(shipyard.solids.every(mesh => mesh.name.startsWith('Shipyard_Hull_'))).toBe(true);
    expect(shipyard.meshes.some(mesh => mesh.name.startsWith('Shipyard_Loading_'))).toBe(true);
    const water = world.meshes.find(mesh => mesh.name === 'Study_Water')!;
    water.computeWorldMatrix(true);
    const tideHeight = water.getBoundingInfo().boundingBox.maximumWorld.y;
    const rail = shipyard.meshes.find(mesh => mesh.name === 'Shipyard_Haulway_Tar-darkened oak')!;
    rail.computeWorldMatrix(true);
    const bounds = rail.getBoundingInfo().boundingBox;
    expect(rail.isPickable).toBe(false);
    expect(bounds.maximumWorld.z).toBeGreaterThan(72);
    expect(bounds.maximumWorld.y).toBeGreaterThan(tideHeight + 4);
    expect(bounds.minimumWorld.y).toBeLessThan(tideHeight);
    expect(bounds.minimumWorld.z).toBeLessThan(6);
    const bottom = rail.getVerticesData('position')!;
    const frame = rail.getWorldMatrix();
    const sample = Vector3.Zero();
    let submergedOnSeabed = false;
    for (let i = 0; i < bottom.length; i += 3) {
      Vector3.TransformCoordinatesFromFloatsToRef(bottom[i], bottom[i + 1], bottom[i + 2], frame, sample);
      if (sample.y < tideHeight && sample.z < 12 && (continentHeightAt(sample) ?? Infinity) < tideHeight) {
        submergedOnSeabed = true;
        break;
      }
    }
    expect(submergedOnSeabed).toBe(true);

    const surface = createContinentSurface(continentFootprints([...continentSolids(world.meshes), ...shipyard.solids], port.footprints));
    const navigation = createContinentNavigation(surface, port.platforms);
    const repair = discoveries.find(site => site.id === 'harbor-boat-yard')!;
    let position = { x: 0, z: 4 };
    const route = navigation.path(position, repair);
    expect(route.length).toBeGreaterThan(0);
    for (let i = 0; route.length && i < 6000; i++) {
      position = navigation.step(position, route, { x: 0, z: 0 }, 1 / 30);
    }
    expect(Math.hypot(position.x - repair.x, position.z - repair.z)).toBeLessThan(0.5);
  } finally {
    scene.dispose();
    engine.dispose();
  }
}, 30_000);
