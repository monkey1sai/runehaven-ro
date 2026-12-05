import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/loaders/glTF';
import { expect, it } from 'vitest';
import layout from '../src/data/world/world-blockout.json';
import surfaceData from '../src/data/world/continent-surface.json';
import { loadContinentPort } from '../src/scenes/harbor/continent-port';
import { createContinentSurface, continentHeightAt } from '../src/scenes/harbor/continent-surface';
import { continentSolids, continentFootprints } from '../src/scenes/harbor/continent-obstacles';
import { createContinentNavigation } from '../src/scenes/harbor/continent-navigation';
import { CONTINENT_DISCOVERIES } from '../src/scenes/harbor/continent-discoveries';
import { blockoutStart, closestBlockoutRoad } from '../src/scenes/harbor/world-blockout-navigation';
import type { GroundPoint } from '../src/scenes/harbor/movement';

it('walks from the gate onto a measured mainland and reaches the field sites with the shipped obstacles', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const load = (url: string, target: Scene) =>
    ImportMeshAsync(readFileSync(url.startsWith('/assets_raw/') ? url.slice(1) : 'public' + url), target, { pluginExtension: '.glb' });
  try {
    const { meshes } = await load(layout.source.glb, scene);
    const root = new TransformNode('Blockout world', scene);
    root.rotation.y = Math.PI;
    for (const mesh of meshes) if (!mesh.parent) mesh.parent = root;
    const port = await loadContinentPort(scene, meshes, continentHeightAt, load);
    const blockers = continentFootprints(continentSolids(meshes), port.footprints);
    const surface = createContinentSurface(blockers);
    const nav = createContinentNavigation(surface, port.platforms);
    function walk(from: GroundPoint, target: GroundPoint, atlas = false) {
      const route = nav.path(from, target, atlas);
      expect(route.length, 'path to ' + JSON.stringify(target)).toBeGreaterThan(0);
      let p = from;
      for (let i = 0; route.length && i < 300000; i++) p = nav.step(p, route, { x: 0, z: 0 }, 1 / 30);
      if (Math.hypot(p.x - target.x, p.z - target.z) > 0.05) {
        const r = closestBlockoutRoad(p);
        console.info('Failed approach', { groundY: surface.heightAt(p), roadY: r.height,
          edgeDistance: r.gap - r.width + layout.playerRadiusM, next: route[0], dry: surface.contains(p) });
      }
      expect(Math.hypot(p.x - target.x, p.z - target.z), JSON.stringify({ from, target, stopped: p })).toBeLessThan(0.05);
      return p;
    }
    const bank = { x: 23, z: 111, height: 1 };
    expect(nav.canTraverse(blockoutStart, blockoutStart)).toBe(true);
    expect(nav.canTraverse(blockoutStart, { x: 0, z: -10000 })).toBe(false);
    // The plank under the opening camera click used to ignore the mouse entirely.
    walk(blockoutStart, { x: -1.1467, z: 13.6553 });
    walk(blockoutStart, CONTINENT_DISCOVERIES[0]);
    walk(blockoutStart, bank, true);
    const area = nav.measureFrom(bank);
    expect(area.lowerBoundM2).toBeGreaterThan(3181540);
    const { outside, water, slope } = area.rejectedCells;
    const landUpperBound = (surfaceData.columns * surfaceData.rows - outside - water - slope) * surfaceData.step ** 2;
    // Gross upper bound may count roadside dry ground twice. Use the original
    // road union upper bound, including bridges, to remain conservative.
    const roadUpperBound = 107191;
    const deckUpperBound = port.platforms.reduce((sum, { bounds: b }) =>
      sum + (b.maxX - b.minX) * (b.maxZ - b.minZ), 0);
    expect(landUpperBound + roadUpperBound + deckUpperBound).toBeLessThan(4772310);
    for (const region of Object.keys(area.byRegionM2)) expect(area.byRegionM2[region]).toBeGreaterThan(0);
    console.info('Connected land from ferry road', JSON.stringify({ ...area, landUpperBound, roadUpperBound, deckUpperBound, blockers: blockers.length }));
    for (const platform of port.platforms) {
      const p = { x: (platform.bounds.minX + platform.bounds.maxX) / 2, z: platform.bounds.minZ + 0.2 };
      walk(blockoutStart, p);
      walk(p, blockoutStart, true);
    }
    for (const site of CONTINENT_DISCOVERIES) {
      const road = closestBlockoutRoad(site).center;
      const start = walk(blockoutStart, road, true);
      const p = walk(start, site);
      walk(p, road, true);
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
}, 120000);
