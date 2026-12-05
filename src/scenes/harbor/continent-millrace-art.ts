import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';

function smooth(value: number) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

export function installMillraceShallows(scene: Scene) {
  const water = scene.getMeshByName('Harbor_Water');
  const native = water?.getVerticesData(VertexBuffer.PositionKind);
  if (!water || !native) return;
  const positions = Float32Array.from(native);
  const colors = water.getVerticesData(VertexBuffer.ColorKind);
  const channels = water.getVertexBuffer(VertexBuffer.ColorKind)?.getSize() ?? 0;
  const tint = colors && (channels === 3 || channels === 4) && colors.length === positions.length / 3 * channels
    ? Float32Array.from(colors) : undefined;
  const matrix = water.computeWorldMatrix(true);
  const local = matrix.clone().invert();
  const point = Vector3.Zero();
  for (let i = 0; i < positions.length; i += 3) {
    Vector3.TransformCoordinatesFromFloatsToRef(positions[i], positions[i + 1], positions[i + 2], matrix, point);
    // The coarse z=30 terrain row rises above the tide between the basin and millrace.
    const centerX = -3.4 + 0.8 * Math.sin(point.z * 0.33);
    const across = smooth((11.2 - Math.abs(point.x - centerX)) / 3.8);
    const along = smooth((point.z - 22) / 6) * smooth((41 - point.z) / 7);
    const shallow = across * along;
    if (shallow === 0) continue;
    point.y = Math.max(point.y, -0.41 + 0.26 * shallow);
    Vector3.TransformCoordinatesToRef(point, local, point).toArray(positions, i);
    if (tint) {
      const j = i / 3 * channels;
      tint[j] *= 1 + 0.17 * shallow;
      tint[j + 1] *= 1 + 0.10 * shallow;
      tint[j + 2] *= 1 + 0.02 * shallow;
    }
  }
  water.setVerticesData(VertexBuffer.PositionKind, positions);
  // Blender exports the opaque water tint as RGB; Babylon's default color stride is RGBA.
  if (tint) water.setVerticesData(VertexBuffer.ColorKind, tint, false, channels);
  water.refreshBoundingInfo(false, false);
}
