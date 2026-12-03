import { describe, expect, it } from 'vitest';
import { DUMMY_CLEARANCE, MOVE_SPEED, type GroundPoint } from '../src/scenes/harbor/movement';
import { harborClickPath, harborRouteStep, routeLocation } from '../src/scenes/harbor/route-navigation';

const STEP_DISTANCE = MOVE_SPEED / 120;
const TREE = { x: 1, z: 22 };

function expectOutsideObstacles(point: GroundPoint) {
  expect(Math.hypot(point.x, point.z)).toBeGreaterThanOrEqual(DUMMY_CLEARANCE - 1e-8);
  expect(Math.hypot(point.x - TREE.x, point.z - TREE.z)).toBeGreaterThanOrEqual(0.75 - 1e-8);
}

function followClick(start: GroundPoint, pick: GroundPoint) {
  const waypoints = harborClickPath(start, pick);
  expect(waypoints.length).toBeGreaterThan(0);
  let point = start;
  let crossedGate = false;
  for (const waypoint of waypoints) {
    for (let tick = 0; tick < 3_000; tick++) {
      const dx = waypoint.x - point.x;
      const dz = waypoint.z - point.z;
      const gap = Math.hypot(dx, dz);
      if (gap < 0.03) break;
      const scale = Math.min(gap, STEP_DISTANCE) / gap;
      const next = harborRouteStep(point, { x: dx * scale, z: dz * scale });
      expectOutsideObstacles(next);
      expect(Math.hypot(next.x - point.x, next.z - point.z)).toBeLessThanOrEqual(STEP_DISTANCE + 1e-8);
      if ((next.z > 3.68) !== (point.z > 3.68)) {
        const ratio = (3.68 - point.z) / (next.z - point.z);
        expect(Math.abs(point.x + (next.x - point.x) * ratio)).toBeLessThanOrEqual(0.68 + 1e-8);
        crossedGate = true;
      }
      point = next;
    }
    expect(Math.hypot(point.x - waypoint.x, point.z - waypoint.z)).toBeLessThan(0.03);
  }
  return { point, crossedGate };
}

describe('harbor route navigation', () => {
  it('walks from the training yard to the ferry and back with one destination each way', () => {
    const start = { x: 2.5, z: -2 };
    const ferry = { x: 12, z: 65 };
    const outbound = followClick(start, ferry);
    expect(outbound.crossedGate).toBe(true);
    expect(routeLocation(outbound.point)).toBe('ferry');
    const inbound = followClick(outbound.point, start);
    expect(inbound.crossedGate).toBe(true);
    expect(routeLocation(inbound.point)).toBe('yard');
    expect(Math.hypot(inbound.point.x - start.x, inbound.point.z - start.z)).toBeLessThan(0.03);
  });

  it('keeps a keyboard approach beside the rear courtyard wall until it reaches the opening', () => {
    expect(harborRouteStep({ x: 2.5, z: 3.68 }, { x: 0, z: 0.4 })).toEqual({ x: 2.5, z: 3.68 });
    const next = harborRouteStep({ x: 0.2, z: 3.65 }, { x: 0, z: 0.4 });
    expect(next.z).toBeGreaterThan(4);
    expect(routeLocation(next)).toBe('gate');
  });

  it.each([-1, 1])('slides along the rail and keeps rail clicks on its walkable side (%s)', side => {
    const start = { x: side * 1.92, z: 12 };
    const next = harborRouteStep(start, { x: side * 0.3, z: 0.2 });
    expect(next.x).toBeCloseTo(side * 1.93);
    expect(next.z).toBeCloseTo(12.2);
    const { point } = followClick({ x: 0, z: 11 }, { x: side * 2.28, z: 14 });
    expect(point.x).toBeCloseTo(side * 1.93, 1);
    expect(point.z).toBeCloseTo(14, 1);
  });

  it.each([-1, 1])('clicks the tree and stops within reach on the approaching side (%s)', side => {
    const { point } = followClick({ x: TREE.x, z: TREE.z + side * 2 }, TREE);
    expect(point.z).toBeCloseTo(TREE.z + side * 0.79, 1);
  });

  it('steers a sustained head-on keyboard approach around the tree without cutting through it', () => {
    const start = { x: 1, z: 20 };
    const longStep = harborRouteStep(start, { x: 0, z: 4 });
    expectOutsideObstacles(longStep);
    expect(longStep.x).toBeGreaterThan(1.5);
    expect(longStep.z).toBeLessThan(TREE.z);
    let point = start;
    for (let tick = 0; tick < 170; tick++) {
      point = harborRouteStep(point, { x: 0, z: STEP_DISTANCE });
      expectOutsideObstacles(point);
    }
    expect(point.x).toBeGreaterThan(1.5);
    expect(point.z).toBeGreaterThan(23);
  });

  it('hands back no replacement path for an invalid pick', () => {
    expect(harborClickPath({ x: 2, z: -1 }, { x: NaN, z: 1 })).toEqual([]);
  });
});
