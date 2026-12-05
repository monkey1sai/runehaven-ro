import { describe, expect, it } from 'vitest';
import terrain from '../src/data/world/continent-surface.json';
import layout from '../src/data/world/world-blockout.json';
import { createContinentSurface } from '../src/scenes/harbor/continent-surface';
import type { GroundPoint } from '../src/scenes/harbor/movement';

const surface = createContinentSurface();

describe('six-region continent terrain', () => {
  it('counts whole, dry, low-slope cells linked to the walking routes once', () => {
    const area = surface.measure();
    const count = Object.values(area.rejectedCells).reduce((sum, rejected) => sum + rejected, area.cells);
    expect(count).toBe(terrain.rows * terrain.columns);
    expect(area.lowerBoundM2).toBe(area.cells * terrain.step ** 2);
    expect(area.lowerBoundM2).toBeGreaterThan(3_181_540);
    expect(area.lowerBoundM2).toBeLessThan(4_772_310);
    expect(area.entryCells).toBeGreaterThan(0);
    expect(Object.values(area.byRegionM2)).toHaveLength(6);
    expect(Object.values(area.byRegionM2).every(value => value > 0)).toBe(true);
    expect(Object.values(area.byRegionM2).reduce((sum, value) => sum + value, 0)).toBe(area.lowerBoundM2);
    expect(surface.measure([]).lowerBoundM2).toBe(0);
    const harborBank = { x: 12, z: 38, height: 0 };
    const fromHarbor = surface.measure([harborBank]);
    expect(fromHarbor.lowerBoundM2).toBeGreaterThan(3_181_540);
    expect(Object.values(fromHarbor.byRegionM2).every(value => value > 0)).toBe(true);
  });

  it('uses the Blender triangle diagonal and excludes the ocean, channel and steep rock', () => {
    const near = { x: -252.5, z: 312.5 };
    const col = Math.floor((near.x - terrain.origin[0]) / terrain.step);
    const row = Math.floor((near.z - terrain.origin[1]) / terrain.step);
    const sw = row * (terrain.columns + 1) + col;
    const se = sw + 1;
    const ne = se + terrain.columns + 1;
    expect(surface.heightAt(near)).toBeCloseTo(
      0.25 * terrain.heights[sw] + 0.50 * terrain.heights[se] + 0.25 * terrain.heights[ne],
      10,
    );
    expect(surface.heightAt({ x: 0, z: 15 })).toBeCloseTo(-2.6);
    expect(surface.contains({ x: 0, z: 15 })).toBe(false);
    expect(surface.contains({ x: 1600, z: 0 })).toBe(false);
    expect(surface.contains({ x: Infinity, z: 0 })).toBe(false);
    expect(surface.canMove({ x: 15, z: 25 }, { x: -15, z: 5 })).toBe(false);
    const start = { x: 12, z: 38 };
    const dock = { x: -21, z: 24 };
    const aroundChannel = surface.path(start, dock);
    expect(aroundChannel.length).toBeGreaterThan(1);
    expect(aroundChannel.at(-1)).toEqual(dock);
    for (let i = 0; i < aroundChannel.length; i++) {
      expect(surface.canMove(aroundChannel[i - 1] ?? start, aroundChannel[i])).toBe(true);
    }
  });

  it('keeps terrain below the played road and outside the higher native harbor tide', () => {
    for (const points of Object.values(layout.sections)) {
      for (let i = 1; i < points.length; i++) {
        const [ax, az, , aHeight] = points[i - 1];
        const [bx, bz, , bHeight] = points[i];
        const steps = Math.ceil(Math.hypot(bx - ax, bz - az) * 2);
        for (let j = 0; j <= steps; j++) {
          const t = j / steps;
          const ground = surface.heightAt({ x: ax + (bx - ax) * t, z: az + (bz - az) * t });
          if (ground !== undefined && ground > aHeight + (bHeight - aHeight) * t - 0.0799) {
            throw new Error(`The terrain touches the road on the segment through ${ax}, ${az} at ${t}.`);
          }
        }
      }
    }
    for (const point of [{ x: 6.38, z: 37.35 }, { x: 8.72, z: 59.15 }]) {
      expect(surface.heightAt(point)).toBeGreaterThan(terrain.waterLevel);
      expect(surface.heightAt(point)).toBeLessThan(terrain.harborTide.level);
      expect(surface.contains(point)).toBe(false);
      const shore = surface.projectTarget(point);
      expect(shore).toBeDefined();
      expect(surface.contains(shore!)).toBe(true);
      expect(surface.heightAt(shore!)).toBeGreaterThan(terrain.harborTide.level);
    }
    expect(surface.contains({ x: 12, z: 38 })).toBe(true);
  });

  it('projects a blocked click to reachable land and walks around a visible building', () => {
    const from = { x: -254, z: 348 };
    const goal = { x: -276, z: 348 };
    const blocker = [-268, 343, -263, 353] as const;
    const solid = createContinentSurface([blocker]);
    expect(solid.canMove(from, goal)).toBe(false);
    const route = solid.path(from, goal);
    expect(route.length).toBeGreaterThan(1);
    expect(route.at(-1)).toEqual(goal);
    for (let i = 0; i < route.length; i++) expect(solid.canMove(route[i - 1] ?? from, route[i])).toBe(true);
    const click = { x: -263, z: 348 };
    const edge = solid.path(from, click).at(-1)!;
    expect(solid.projectTarget(click)).toEqual(edge);
    expect(solid.contains(edge)).toBe(true);
    expect(edge.x - click.x).toBeGreaterThan(0.3);
    expect(edge.x - click.x).toBeLessThan(0.4);
    expect(solid.measure().lowerBoundM2).toBeLessThan(surface.measure().lowerBoundM2);
  });

  it.each([
    ['harbor', { x: -21, z: 24 }],
    ['grassland', { x: -259, z: 343 }],
    ['forest', { x: -431, z: 830 }],
    ['mine', { x: 536, z: 797 }],
    ['mountain', { x: -12, z: 1321 }],
    ['sanctuary', { x: 588, z: 219 }],
  ] as [string, GroundPoint][])('admits the %s discovery as a ground destination', (_region, point) => {
    expect(surface.contains(point)).toBe(true);
    expect(surface.componentAt(point)).toBeGreaterThanOrEqual(0);
  });
});
