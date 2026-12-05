import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import planting from '../src/data/world/continent-ecology.json';
import discoveries from '../src/data/world/continent-discoveries.json';
import { corridorDressingFootprints, corridorDressingSites } from '../src/scenes/harbor/continent-corridor';
import { canScatterContinentGrass } from '../src/scenes/harbor/continent-ecology';
import { createContinentSurface } from '../src/scenes/harbor/continent-surface';
import { blockoutStart, closestBlockoutRoad } from '../src/scenes/harbor/world-blockout-navigation';

const assets = new URL('../assets_raw/world/harbor/pilot/continent-ecology/', import.meta.url);

describe('continent ecology', () => {
  it('ships the forked village oak as one compact tinted prototype', () => {
    const glb = readFileSync(new URL('meadow-hero-oak.glb', assets));
    expect(glb.length).toBeLessThan(75_000);
    const manifest = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
    expect(manifest.nodes).toEqual([expect.objectContaining({ name: 'Meadow_Hero_Oak' })]);
    expect(manifest.meshes[0].primitives).toHaveLength(1);
    const [primitive] = manifest.meshes[0].primitives;
    expect(primitive.attributes).toHaveProperty('COLOR_0');
    expect(manifest.accessors[primitive.indices].count / 3).toBeLessThanOrEqual(850);
    const { min, max } = manifest.accessors[primitive.attributes.POSITION];
    expect(min[1]).toBeGreaterThanOrEqual(-.2);
    expect(max[1]).toBeLessThan(4.5);
  });

  it('keeps grass off travel lanes, work crops, and wet or obstructed ground', () => {
    const dryLand = { contains: () => true };
    expect(canScatterContinentGrass(blockoutStart, dryLand)).toBe(false);
    const platform = { bounds: { minX: -5.7, maxX: 5.7, minZ: -3.7, maxZ: 4 } };
    expect(canScatterContinentGrass({ x: 4, z: -2 }, dryLand, [platform])).toBe(false);
    for (const [x, z] of planting.farmPlots) expect(canScatterContinentGrass({ x, z }, dryLand)).toBe(false);
    const meadow = { x: -48, z: 47 };
    expect(canScatterContinentGrass(meadow, dryLand)).toBe(true);
    expect(canScatterContinentGrass(meadow, { contains: () => false })).toBe(false);
  });

  it('ships the Blender-authored variants within texture and payload budgets', () => {
    const glb = readFileSync(new URL('continent-ecology.glb', assets));
    expect(glb.toString('ascii', 0, 4)).toBe('glTF');
    const manifest = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
    expect(manifest.nodes.map(({ name }: { name: string }) => name)).toEqual(expect.arrayContaining([
      'SM_Oak_01', 'SM_Oak_02', 'SM_Oak_03', 'Fir_Bark', 'Fir_Needles', 'Meadow_Grass', 'Bank_Sedge', 'Alpine_Fescue',
      'Meadow_Hedgerow', 'Forest_Understory', 'Ridge_Strata', 'Birch_Bark', 'Birch_Crown',
    ]));
    expect(glb.byteLength).toBeLessThan(600_000);
    expect(manifest.images).toEqual([expect.objectContaining({ mimeType: 'image/jpeg', bufferView: expect.any(Number) })]);
    const fir = manifest.nodes.find(({ name }: { name: string }) => name === 'Fir_Needles');
    expect(manifest.meshes[fir.mesh].primitives[0].attributes).toHaveProperty('COLOR_0');
    for (const name of ['Meadow_Hedgerow', 'Forest_Understory', 'Ridge_Strata']) {
      const { mesh } = manifest.nodes.find((node: { name: string }) => node.name === name);
      const primitive = manifest.meshes[mesh].primitives[0];
      expect(manifest.accessors[primitive.indices].count / 3).toBeLessThan(224);
      expect(primitive.attributes).toHaveProperty('COLOR_0');
      expect(primitive.attributes).toHaveProperty('TEXCOORD_0');
      const { min, max } = manifest.accessors[primitive.attributes.POSITION];
      expect(max[0] - min[0]).toBeLessThan(2.4 * (max[1] - min[1]));
    }
    for (const name of ['meadow-surface', 'forest-litter', 'weathered-stone']) {
      const png = readFileSync(new URL(name + '.png', assets));
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([512, 512]);
    }
    expect(planting.treeSites).toHaveLength(new Set(planting.treeSites.map(([x, z]) => x + ',' + z)).size);
  });

  it('places the new route landmarks on coherent ground clear of roads, water and interactions', () => {
    const surface = createContinentSurface();
    const blockedByNewProps = createContinentSurface(corridorDressingFootprints);
    for (const [{ x, z }, [minX, minZ, maxX, maxZ]] of corridorDressingSites.map((site, index) =>
      [site, corridorDressingFootprints[index]] as const)) {
      expect(canScatterContinentGrass({ x, z }, surface), `clear landmark center ${x},${z}`).toBe(true);
      expect(blockedByNewProps.contains({ x, z })).toBe(false);
      expect(discoveries.every(site => Math.hypot(x - site.x, z - site.z) > site.radiusM + 16)).toBe(true);
      for (const point of [{ x: minX, z: minZ }, { x: minX, z: maxZ }, { x: maxX, z: minZ }, { x: maxX, z: maxZ }]) {
        const road = closestBlockoutRoad(point);
        expect(road.gap - road.width, `clear footprint ${x},${z}`).toBeGreaterThan(1);
        expect(surface.heightAt(point), `supported footprint ${x},${z}`).toBeDefined();
      }
    }
    const artwork = readFileSync(new URL('corridor-dressing.glb', assets));
    expect(artwork.length).toBeLessThan(100_000);
    const manifest = JSON.parse(artwork.toString('utf8', 20, 20 + artwork.readUInt32LE(12)));
    expect(manifest.nodes.map(({ name }: { name: string }) => name)).toEqual([
      'Mine_Spoil_Trestle', 'Ridge_Windcut', 'Valley_Windfall',
    ]);
    for (const { primitives } of manifest.meshes) {
      expect(primitives).toHaveLength(1);
      expect(primitives[0].attributes).toHaveProperty('COLOR_0');
      expect(manifest.accessors[primitives[0].indices].count / 3).toBeLessThanOrEqual(700);
    }
  });
});
