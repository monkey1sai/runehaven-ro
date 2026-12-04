import { describe, expect, it } from 'vitest';
import { DUMMY_CLEARANCE, HarborMovementClock, MOVE_SPEED, moveOnGround, reachableGround } from '../src/scenes/harbor/movement';

describe('harbor courtyard movement', () => {
  it('sweeps even when a full step would cross the dummy', () => {
    const next = moveOnGround({ x: 0, z: -2 }, { x: 0, z: 4 });
    expect(next.z).toBeCloseTo(-DUMMY_CLEARANCE);
    expect(next.x).toBeGreaterThan(0);
  });

  it('slides off a head-on approach without crossing the dummy footprint', () => {
    let point = { x: 0, z: -2 };
    for (let frame = 0; frame < 140; frame++) {
      point = moveOnGround(point, { x: 0, z: 0.08 });
      expect(Math.hypot(point.x, point.z)).toBeGreaterThanOrEqual(DUMMY_CLEARANCE - 1e-9);
    }
    expect(point.z).toBe(3.68);
  });

  it('keeps a diagonal move sliding along the courtyard edge', () => {
    expect(moveOnGround({ x: 5.68, z: -2 }, { x: 0.3, z: 0.2 })).toEqual({ x: 5.68, z: -1.8 });
    expect(reachableGround({ x: 8, z: 6 }, { x: 2, z: 0 })).toEqual({ x: 5.68, z: 3.68 });
  });

  it('keeps the along-wall position when a wall pick lands outside the walkable court', () => {
    expect(reachableGround({ x: -6.4, z: 1.7 }, { x: 2, z: 0 })).toEqual({ x: -5.68, z: 1.7 });
  });

  it('targets accessible ground right beside the dummy when the click overlaps its footprint', () => {
    const goal = reachableGround({ x: 0, z: 0 }, { x: 0, z: -2 });
    expect(goal.x).toBe(0);
    expect(goal.z).toBeCloseTo(-(DUMMY_CLEARANCE + 0.04));
  });

  it('steers toward clicked ground on the opposite side after passing the dummy', () => {
    const goal = { x: 0, z: 2 };
    let point = { x: 0, z: -2 };
    for (let frame = 0; frame < 140; frame++) {
      const dx = goal.x - point.x;
      const dz = goal.z - point.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.03) break;
      const scale = Math.min(distance, 0.08) / distance;
      point = moveOnGround(point, { x: dx * scale, z: dz * scale });
      expect(Math.hypot(point.x, point.z)).toBeGreaterThanOrEqual(DUMMY_CLEARANCE - 1e-9);
    }
    expect(Math.hypot(point.x - goal.x, point.z - goal.z)).toBeLessThan(0.03);
  });
});

describe('harbor movement clock', () => {
  it.each([2.5, 0])('advances the same held direction for one second at 5 FPS and 60 FPS from x=%s', x => {
    function holdForward(frames: number) {
      const clock = new HarborMovementClock();
      let point = { x, z: -2 };
      const tick = (step: number) => {
        point = moveOnGround(point, { x: 0, z: MOVE_SPEED * step });
        expect(Math.hypot(point.x, point.z)).toBeGreaterThanOrEqual(DUMMY_CLEARANCE - 1e-9);
      };
      for (let frame = 0; frame <= frames; frame++) clock.advance(frame * 1000 / frames, tick);
      return point;
    }

    const slow = holdForward(5);
    const fast = holdForward(60);
    expect(slow).toEqual(fast);
    if (x === 0) expect(slow.x).toBeGreaterThan(0.25);
    else expect(slow.z).toBeCloseTo(-2 + MOVE_SPEED);
  });

  it('discards hidden or suspended time and resumes from the next active frame', () => {
    const clock = new HarborMovementClock();
    let elapsed = 0;
    const tick = (seconds: number) => { elapsed += seconds; };
    clock.advance(0, tick);
    clock.advance(100, tick);
    clock.reset();
    clock.advance(300, tick);
    clock.advance(400, tick);
    clock.advance(2400, tick);
    expect(elapsed).toBeCloseTo(0.2);
    clock.advance(2600, tick);
    expect(elapsed).toBeCloseTo(0.4);
  });
});
