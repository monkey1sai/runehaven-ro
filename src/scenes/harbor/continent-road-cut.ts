import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';

class RoadCut extends MaterialPluginBase {
  constructor(material: PBRMaterial, private readonly cut: string) {
    super(material, 'ContinentRoadCut', 220, {}, true, true);
  }

  getCustomCode(shaderType: string) {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        float roadCutCross(vec2 a, vec2 b) {
          return a.x * b.y - a.y * b.x;
        }
        bool roadCutAbove(vec3 p, vec3 a, vec3 b, vec3 c) {
          if (any(lessThan(p.xz, min(min(a.xz, b.xz), c.xz))) ||
              any(greaterThan(p.xz, max(max(a.xz, b.xz), c.xz)))) return false;
          vec2 ab = b.xz - a.xz;
          vec2 ac = c.xz - a.xz;
          vec2 ap = p.xz - a.xz;
          float denominator = roadCutCross(ab, ac);
          float u = roadCutCross(ap, ac) / denominator;
          float v = roadCutCross(ab, ap) / denominator;
          return min(u, v) >= 0.0 && u + v <= 1.0 &&
            p.y > a.y + u * (b.y - a.y) + v * (c.y - a.y) - 0.015;
        }`,
      CUSTOM_FRAGMENT_MAIN_BEGIN: this.cut ?? '',
    };
  }
}

/** Render the road cut only where the ground fills the existing paved footprint. */
export function clearRoadOverburden(road: AbstractMesh, terrain: readonly AbstractMesh[]): void {
  const positions = road.getVerticesData(VertexBuffer.PositionKind);
  const indices = road.getIndices();
  if (!positions || !indices) return;
  const world = road.computeWorldMatrix(true);
  const vertices = Array.from({ length: positions.length / 3 }, (_, i) =>
    Vector3.TransformCoordinates(Vector3.FromArray(positions, i * 3), world));
  const triangles = [];
  for (let i = 0; i < indices.length; i += 3) {
    const points = [vertices[indices[i]], vertices[indices[i + 1]], vertices[indices[i + 2]]];
    const [a, b, c] = points;
    if (Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) < 0.001) continue;
    triangles.push({
      points,
      minX: Math.min(a.x, b.x, c.x), maxX: Math.max(a.x, b.x, c.x),
      minZ: Math.min(a.z, b.z, c.z), maxZ: Math.max(a.z, b.z, c.z),
    });
  }
  const shaderPoint = (point: Vector3) => `vec3(${point.asArray().map(n => n.toFixed(5)).join(',')})`;
  // Babylon shares an effect when the plugin and defines match. Every affected
  // tile uses the same cut, so visibility order cannot choose a partial shader.
  const cases = triangles.map(({ points }) => `if (roadCutAbove(vPositionW, ${points.map(shaderPoint).join(',')})) discard;`);
  const dressed = new Map<PBRMaterial, PBRMaterial>();
  for (const mesh of terrain) {
    if (!mesh.name.startsWith('Study_Terrain_') || !(mesh.material instanceof PBRMaterial)) continue;
    mesh.computeWorldMatrix(true);
    const bounds = mesh.getBoundingInfo().boundingBox;
    const clipped = triangles.some(t => t.maxX >= bounds.minimumWorld.x && t.minX <= bounds.maximumWorld.x &&
      t.maxZ >= bounds.minimumWorld.z && t.minZ <= bounds.maximumWorld.z);
    if (!clipped) continue;
    let material = dressed.get(mesh.material);
    if (!material) {
      material = mesh.material.clone(`${mesh.material.name} / Sanctuary road cut`);
      new RoadCut(material, cases.join('\n'));
      dressed.set(mesh.material, material);
    }
    mesh.material = material;
  }
}
