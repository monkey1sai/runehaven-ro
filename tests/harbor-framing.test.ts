import { describe, expect, it } from 'vitest';
import { gateSideView, harborCameraX, harborFieldOfView, harborView } from '../src/scenes/harbor/framing';
import { reachableGround } from '../src/scenes/harbor/movement';

describe('harbor camera framing', () => {
  it('lifts both side views between the towers and lowers the camera beyond the gate', () => {
    for (const side of [-Math.PI / 2, Math.PI / 2]) {
      expect(gateSideView(6, side)).toBe(1);
      expect(gateSideView(10, side)).toBeCloseTo(0.5);
      expect(gateSideView(12, side)).toBe(0);
    }
    expect(gateSideView(6, 0)).toBe(0);
    expect(gateSideView(6, Math.PI)).toBe(0);
  });
  it('holds the original horizontal composition at the desktop spawn', () => {
    const aspect = 16 / 9;
    expect(harborCameraX(2.5, -2, Math.tan(harborFieldOfView(aspect) / 2) * aspect)).toBe(0);
  });

  it.each([0.5, 1, 16 / 9, 2.4])('keeps the traveler in view at every corner at aspect %s', aspect => {
    const slope = Math.tan(harborFieldOfView(aspect) / 2);
    const tilt = Math.atan2(harborView.targetHeight - harborView.height, harborView.targetZ - harborView.z);
    for (const directionX of [-1, 1]) {
      for (const directionZ of [-1, 1]) {
        const point = reachableGround({ x: 100 * directionX, z: 100 * directionZ }, { x: 2.5, z: -2 });
        const cameraX = harborCameraX(point.x, point.z, slope * aspect);
        for (const height of [0, 1.70]) {
          const dy = height - harborView.height;
          const dz = point.z - 0.4 - harborView.z;
          const depth = dy * Math.sin(tilt) + dz * Math.cos(tilt);
          const outerEdge = Math.abs(point.x - cameraX) + 0.50;
          expect(outerEdge / (depth * slope * aspect)).toBeLessThan(1);
          expect(Math.abs((dy * Math.cos(tilt) - dz * Math.sin(tilt)) / (depth * slope))).toBeLessThan(1);
        }
      }
    }
  });
});
