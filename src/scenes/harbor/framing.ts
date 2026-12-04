export const harborView = {
  height: 3.85,
  z: -10.8,
  targetHeight: 1.36,
  targetZ: 0.35,
};

const viewLength = Math.hypot(harborView.targetHeight - harborView.height, harborView.targetZ - harborView.z);
const forwardY = (harborView.targetHeight - harborView.height) / viewLength;
const forwardZ = (harborView.targetZ - harborView.z) / viewLength;

export function harborFieldOfView(aspect: number): number {
  return Math.min(1.6, Math.max(0.68, 2 * Math.atan(0.63 / Math.max(0.1, aspect))));
}

// At melee distance a low, straight-on view puts the boar directly behind the hero.
// Find the nearest clear three-quarter view, whether the enemy approaches from ahead or behind.
export function millOpeningOrbit(yaw: number, enemyBearing: number): number {
  const difference = yaw - enemyBearing;
  const angle = Math.atan2(Math.sin(2 * difference), Math.cos(2 * difference)) / 2;
  const minimum = Math.PI / 3;
  return (angle > 0 ? 1 : -1) * Math.max(0, minimum - Math.abs(angle));
}

// Looking across the narrow gate from ground height passes through several separate tower pieces.
// Lift the side view above the passage and ease back down as the traveler clears the towers.
export function gateSideView(z: number, yaw: number): number {
  const proximity = Math.max(0, Math.min(1, (5.5 - Math.abs(z - 6)) / 3));
  const across = Math.max(0, Math.min(1, (Math.abs(Math.sin(yaw)) - 0.3) / 0.6));
  const weight = proximity * across;
  return weight * weight * (3 - 2 * weight);
}

// A dead zone preserves the harbor composition until the traveler approaches either screen edge.
export function harborCameraX(x: number, z: number, horizontalSlope: number): number {
  const headDepth = (1.70 - harborView.height) * forwardY + (z - harborView.z) * forwardZ;
  const visibleHalfWidth = Math.max(0, (headDepth - 0.40) * horizontalSlope - 0.55);
  return Math.sign(x) * Math.max(0, Math.abs(x) - visibleHalfWidth);
}
