import { describe, expect, it } from 'vitest';
import { PvpFrameClock } from '../../src/ui/pvp-clock';
import { createPvpLabCombat } from '../../src/data/pvp/lab';

describe('PvP browser frame clock', () => {
  it('feeds integer milliseconds to the real core across 600 fractional 60 Hz frames without cumulative drift', () => {
    const clock = new PvpFrameClock();
    const combat = createPvpLabCombat();
    clock.tick(1000);
    let elapsed = 0;
    for (let frame = 1; frame <= 600; frame++) {
      const delta = clock.tick(1000 + frame * 1000 / 60);
      expect(Number.isSafeInteger(delta)).toBe(true);
      elapsed += delta;
      expect(() => combat.advanceTo(elapsed)).not.toThrow();
    }
    expect(elapsed).toBeLessThanOrEqual(10000);
    expect(elapsed).toBeGreaterThan(9999);
    expect(combat.snapshot().now).toBe(elapsed);
  });

  it('does not count paused wall time on resume and preserves the earned fractional remainder', () => {
    const clock = new PvpFrameClock();
    expect(clock.tick(1000)).toBe(0);
    expect(clock.tick(1016.75)).toBe(16);
    clock.pause();
    expect(clock.tick(9000)).toBe(0);
    expect(clock.tick(9016.75)).toBe(17);
  });

  it('clears the remainder and old frame origin on reset', () => {
    const clock = new PvpFrameClock();
    clock.tick(1000);
    clock.tick(1016.75);
    clock.reset();
    expect(clock.tick(9000)).toBe(0);
    expect(clock.tick(9016.75)).toBe(16);
  });

  it('keeps the existing 100ms per-frame cap and does not repay discarded stall time', () => {
    const clock = new PvpFrameClock();
    clock.tick(1000);
    expect(clock.tick(5000)).toBe(100);
    expect(clock.tick(5016.75)).toBe(16);
    expect(clock.tick(5033.5)).toBe(17);
  });
});
