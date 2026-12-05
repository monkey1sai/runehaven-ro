// Fixed inspection views use the existing harbor lighting, fog and field of view.
export const shoreReviewShots = {
  bridgeSouth: { eye: [0, 5.60, 4.60], target: [0, 0.40, 12.80] },
  bridgeNorth: { eye: [-3.20, 6.60, 21.20], target: [0, 0.40, 13.20] },
  millWheel: { eye: [14.55, 2.65, 36.75], target: [6.38, 1.62, 37.35] },
  bankLadder: { eye: [12.30, 2.35, 61.00], target: [9.18, 0.85, 65.11] },
} as const;

export const millReviewSeconds = [0, 0.75] as const;
export const millReviewSpeed = 0.52;
export const millReviewTurnSeconds = (2 * Math.PI) / millReviewSpeed;
export const ladderReviewFractions = [0, 0.5, 1] as const;

export function millReviewRotation(seconds: number): number {
  // Matches startHarbor's automatic local X rotation in radians per second.
  return Math.max(0, Math.min(2 * Math.PI, seconds * millReviewSpeed));
}

export function ladderReviewFrame(
  from: number,
  to: number,
  fraction: (typeof ladderReviewFractions)[number],
): number {
  return from + (to - from) * fraction;
}
