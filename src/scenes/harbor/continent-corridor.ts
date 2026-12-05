import type { ContinentBox } from './continent-surface';

export const corridorDressingSites = [
  { x: -350, z: 391, yaw: -.25, type: 0, scale: 1.06 },
  { x: -342, z: 534, yaw: 2.72, type: 0, scale: 1.1 },
  { x: 34, z: 736, yaw: -.81, type: 0, scale: 1.13 },
  { x: 183, z: 943, yaw: -.32, type: 1, scale: 1.12 },
  { x: 283, z: 930, yaw: 2.72, type: 1, scale: .98 },
  { x: 407, z: 893, yaw: 3.48, type: 1, scale: 1.03 },
  { x: -275, z: 1316, yaw: 1.48, type: 2, scale: 1.17 },
  { x: -104, z: 1294, yaw: 2.87, type: 2, scale: 1.33 },
  { x: 228, z: 1244, yaw: 1.22, type: 2, scale: 1.12 },
] as const;
export const corridorDressingFootprints: ContinentBox[] = corridorDressingSites.map(({ x, z, scale }) => {
  const extent = 4.6 * scale;
  return [x - extent, z - extent, x + extent, z + extent];
});
