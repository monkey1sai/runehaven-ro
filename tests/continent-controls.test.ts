import { describe, expect, it, vi } from 'vitest';
import { continentStickDirection } from '../src/ui/continent-controls';
import { createContinentTouch } from '../src/ui/continent-touch';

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

describe('continent canvas gestures', () => {
  function fixture() {
    const actions = { tap: vi.fn(), orbit: vi.fn(), zoom: vi.fn() };
    return { ...actions, touch: createContinentTouch(actions) };
  }

  it('taps once with a small movement and accumulates the initial orbit motion', () => {
    const { tap, orbit, touch } = fixture();
    touch.start(1, 40, 50);
    touch.move(1, 43, 55);
    touch.finish(1, 43, 55, true);
    expect(tap).toHaveBeenCalledExactlyOnceWith(43, 55);
    touch.start(2, 40, 50);
    touch.move(2, 43, 50);
    touch.move(2, 50, 50);
    touch.move(2, 49, 51);
    expect(touch.dragging()).toBe(true);
    expect(orbit.mock.calls).toEqual([[10], [-1]]);
    touch.finish(2, 49, 51, true);
    expect(touch.dragging()).toBe(false);
    expect(tap).toHaveBeenCalledTimes(1);
  });

  it('zooms in and out and keeps the remaining finger in orbit after a pinch', () => {
    const { tap, orbit, zoom, touch } = fixture();
    touch.start(1, 40, 50);
    touch.start(2, 60, 50);
    touch.move(2, 80, 50);
    touch.move(1, 50, 50);
    expect(zoom.mock.calls).toEqual([[0.5], [40 / 30]]);
    touch.finish(1, 50, 50, true);
    touch.move(2, 85, 50);
    touch.finish(2, 85, 50, true);
    expect(orbit).toHaveBeenCalledExactlyOnceWith(5);
    expect(tap).not.toHaveBeenCalled();
  });

  it('ignores a third pointer, tiny pinch spans and cancelled input', () => {
    const { tap, orbit, zoom, touch } = fixture();
    touch.start(1, 40, 50);
    touch.start(2, 45, 50);
    expect(touch.start(3, 80, 50)).toBe(false);
    touch.move(2, 50, 50);
    touch.move(3, 85, 50);
    expect(touch.reset()).toEqual([1, 2]);
    touch.finish(1, 40, 50, true);
    touch.start(4, 40, 50);
    touch.finish(4, 40, 50, false);
    expect(touch.dragging()).toBe(false);
    expect(tap).not.toHaveBeenCalled();
    expect(orbit).not.toHaveBeenCalled();
    expect(zoom).not.toHaveBeenCalled();
  });
});
