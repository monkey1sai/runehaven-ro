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

// A dead zone preserves the harbor composition until the traveler approaches either screen edge.
export function harborCameraX(x: number, z: number, horizontalSlope: number): number {
  const headDepth = (1.70 - harborView.height) * forwardY + (z - harborView.z) * forwardZ;
  const visibleHalfWidth = Math.max(0, (headDepth - 0.40) * horizontalSlope - 0.55);
  return Math.sign(x) * Math.max(0, Math.abs(x) - visibleHalfWidth);
}
