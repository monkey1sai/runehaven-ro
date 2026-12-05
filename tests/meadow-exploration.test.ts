import { describe, expect, it } from 'vitest';
import { createMeadowExploration, inMeadow, meadowEntrances } from '../src/scenes/harbor/meadow-exploration';
import type { GroundPoint } from '../src/scenes/harbor/movement';
import {
  blockoutClickPath, closestBlockoutRoad, confineToBlockoutRoad, walkBlockoutStep,
} from '../src/scenes/harbor/world-blockout-navigation';

const meadow = createMeadowExploration([{ minX: -214, maxX: -200, minZ: 308, maxZ: 320 }]);
const noKeys = { x: 0, z: 0 };
const grass = { x: -185, z: 328 };
const distance = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z);

function follow(start: GroundPoint, route: GroundPoint[]) {
  expect(route.length).toBeGreaterThan(0);
  let position = start;
  for (let frame = 0; frame < 120 * 100 && route.length; frame++) {
    position = walkBlockoutStep(position, route, noKeys, 1 / 120, meadow);
    expect(meadow.blocked(position)).toBe(false);
  }
  expect(route).toHaveLength(0);
  return position;
}

describe('翠野村草地', () => {
  it('leaves either road entrance with WASD without widening unmarked areas', () => {
    for (const entry of meadowEntrances) {
      expect(closestBlockoutRoad(entry).gap).toBeCloseTo(0);
      let player = entry;
      for (let frame = 0; frame < 120 * 5; frame++) {
        player = walkBlockoutStep(player, [], { x: 0, z: 1 }, 1 / 120, meadow);
      }
      expect(inMeadow(player)).toBe(true);
      expect(distance(player, confineToBlockoutRoad(player))).toBeGreaterThan(3);
    }
    const elsewhere = { x: -14, z: 151 };
    expect(walkBlockoutStep(elsewhere, [], { x: 1, z: 0 }, 3, meadow)).toEqual(
      walkBlockoutStep(elsewhere, [], { x: 1, z: 0 }, 3),
    );
  });

  it('uses legal paths around the house and back out through the second entrance', () => {
    const [east, west] = meadowEntrances;
    const westField = { x: -231, z: 306 };
    expect(meadow.clear(grass, westField)).toBe(false);
    const across = blockoutClickPath(grass, westField, false, meadow);
    expect(across.length).toBeGreaterThan(1);
    expect(distance(follow(grass, across), westField)).toBeLessThan(0.011);

    const visibleWall = { x: -200, z: 314 };
    const stop = follow(grass, blockoutClickPath(grass, visibleWall, false, meadow));
    expect(stop.x).toBeGreaterThan(visibleWall.x);
    expect(distance(stop, visibleWall)).toBeLessThan(0.5);
    expect(meadow.blocked(stop)).toBe(false);

    const intoMeadow = follow(east, blockoutClickPath(east, westField, false, meadow));
    const nextRoad = { x: -306, z: 329 };
    const exit = blockoutClickPath(intoMeadow, nextRoad, true, meadow);
    expect(exit.some(point => distance(point, west) < 0.001)).toBe(true);
    expect(distance(follow(intoMeadow, exit), nextRoad)).toBeLessThan(0.011);
  });

  it('slides beside the house and holds at the boundary', () => {
    const start = { x: -199.69, z: 315 };
    const beside = walkBlockoutStep(start, [], { x: -1, z: 1 }, 1 / 120, meadow);
    expect(beside.x).toBe(start.x);
    expect(beside.z).toBeGreaterThan(start.z);
    let north = grass;
    for (let frame = 0; frame < 120 * 14; frame++) {
      north = walkBlockoutStep(north, [], { x: 0, z: 1 }, 1 / 120, meadow);
    }
    expect(inMeadow(north)).toBe(true);
    expect(north.z).toBeLessThan(351);
  });

  it('keeps a nearly tangent step outside the house and can move away', () => {
    const start = { x: -199.6999, z: 315 };
    const skim = walkBlockoutStep(start, [], { x: -0.006, z: 1 }, 1 / 120, meadow);
    expect(meadow.blocked(skim)).toBe(false);
    expect(skim.z).toBeGreaterThan(start.z);
    expect(walkBlockoutStep(skim, [], { x: 1, z: 0 }, 1 / 120, meadow).x).toBeGreaterThan(skim.x);
  });

  it('keeps sliding along an angled grass boundary', () => {
    const start = { x: -166.7996974814, z: 284.5279717649 };
    const slide = walkBlockoutStep(start, [], { x: 1, z: -1 }, 1 / 120, meadow);
    expect(inMeadow(start)).toBe(true);
    expect(inMeadow(slide)).toBe(true);
    expect(slide.z).toBeLessThan(start.z - 0.01);
  });
});
