import { HarborMovementClock } from './movement';
import { stepHarborLocomotion } from './route-navigation';

export const stageRunMoments = { launch: 350, turn: 1000, stop: 1650 } as const;
const ready = 200, turn = 850, stop = 1500, end = 1900;

export function createStageRun() {
  const position = { x: 12.1, z: 41.0 };
  const rotation = { y: 0.25 };
  const clock = new HarborMovementClock();
  let time = 0;
  let walking = false;
  let clipSince = 0;
  clock.advance(0, () => {});
  return {
    position,
    rotation,
    advance(timeMs: number) {
      clock.advance(timeMs, step => {
        if (Math.round(time * 1000) >= end) return;
        time += step;
        const elapsed = Math.round(time * 1000);
        const next = stepHarborLocomotion(position, rotation,
          elapsed >= turn && elapsed < stop ? 1 : 0,
          elapsed >= ready && elapsed < turn ? 1 : 0, step);
        if (walking !== next) clipSince = time;
        walking = next;
      });
      const elapsedMs = Math.round(time * 1000);
      const phase = elapsedMs < ready ? '準備' : elapsedMs < turn ? '起跑' : elapsedMs < stop ? '轉向' : '急停';
      return { phase, walking, elapsedMs, clipSeconds: time - clipSince, done: elapsedMs >= end };
    },
  };
}
