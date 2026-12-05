import { describe, expect, it } from 'vitest';
import { continentStickDirection } from '../src/ui/continent-controls';

describe('continent touch movement', () => {
  it('keeps the resting stick still and scales small motion smoothly', () => {
    expect(continentStickDirection(0, 0, 30)).toEqual({ x: 0, z: 0 });
    expect(continentStickDirection(3, -1, 30)).toEqual({ x: 0, z: 0 });
    expect(continentStickDirection(30 * 0.57, 0, 30).x).toBeCloseTo(0.5);
  });

  it('moves upwards in the camera frame and caps fast diagonal movement', () => {
    expect(continentStickDirection(0, -30, 30).z).toBe(1);
    const diagonal = continentStickDirection(-75, 100, 30);
    expect(diagonal.x).toBeCloseTo(-0.6);
    expect(diagonal.z).toBeCloseTo(-0.8);
    expect(Math.hypot(diagonal.x, diagonal.z)).toBeCloseTo(1);
  });
});
